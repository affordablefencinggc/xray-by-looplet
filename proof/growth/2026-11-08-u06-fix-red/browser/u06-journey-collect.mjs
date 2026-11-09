// DERIVED COPY (U-06 analysis, 2026-11-08) of proof/growth/2026-10-22-u06-touch-no-clipping/browser/u06-touch-no-clipping.mjs. Exact change in diffs/u06-journey-collect.mjs.diff. What differs, and why:
// (1) arguments: --viewports=<names> (desktop-1280x800, tablet-834x1112 and the phone widths 414x896, 390x844, 360x740 and 320x568, which are real viewports with isMobile and touch), --tap (every action is a real touch
//     tap, page.touchscreen.tap, as the register text says; without it every action is the mouse click the cited copy has used since the 2026-10-26 refresh), --tag=<name> for the result file name, --shots (a capture of
//     every scanned screen);
// (2) each journey step and each screen scan is recorded (ok or the first line of its error) and the run goes on, so one failing step or screen does not hide the rest; the three scan assertions of the original
//     (no overflow, nothing clipped, every target at least 24 x 24 px) are recorded per screen instead of thrown;
// (3) the scan also lists targets under 44 px (the touch target size usually recommended; the cited rule is 24 px) as information, and reports the widest element past the right edge of the screen; for every clipped control it
//     says whether a person can swipe to it (a scrollable ancestor), scroll the page to it, or not at all (hard-clipped); and a second probe, COVER, brings every control to the middle of the screen and checks that the
//     element at its centre point is the control (the cited scan records that it cannot see a control hidden behind another element);
// (4) the result file is u06-collect-<tag>.json next to this file and says COLLECTED, never PASS.
// SECOND DERIVATION (U-06 fixes, 2026-11-08), exact change in diffs/u06-journey-collect.mjs.diff: (5) one more viewport, phone-375x812 (the chief asked for 390, 375 and 360), and (6) src/styles.css and
// src/studio/takeoffClassification.css are added to the provenance list, so an uncommitted change to the two files this fix touches shows in the result.
// The journey itself (open a synthetic drawing, calibrate, trace a run, import and save a price book, then scan nine screens) is the cited one.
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
const argv = process.argv.slice(2);
const baseUrl = argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8080/";
const inputMode = argv.includes("--tap") ? "tap" : "mouse";
const withShots = argv.includes("--shots");
const ALL = {
  "desktop-1280x800": { name: "desktop-1280x800", width: 1280, height: 800 },
  "tablet-834x1112": { name: "tablet-834x1112", width: 834, height: 1112 },
  "phone-414x896": { name: "phone-414x896", width: 414, height: 896, mobile: true },
  "phone-390x844": { name: "phone-390x844", width: 390, height: 844, mobile: true },
  "phone-375x812": { name: "phone-375x812", width: 375, height: 812, mobile: true },
  "phone-360x740": { name: "phone-360x740", width: 360, height: 740, mobile: true },
  "phone-320x568": { name: "phone-320x568", width: 320, height: 568, mobile: true },
};
const wanted = (argv.find((arg) => arg.startsWith("--viewports=")) ?? "--viewports=desktop-1280x800,tablet-834x1112").slice("--viewports=".length).split(",");
const viewports = wanted.map((name) => { assert.ok(ALL[name], "unknown viewport " + name); return ALL[name]; });
const tag = argv.find((arg) => arg.startsWith("--tag="))?.slice("--tag=".length) ?? (inputMode + "-" + wanted.join("+"));
const resultPath = join(browserDir, "u06-collect-" + tag + ".json");
const fixtures = { aud: "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv" };
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u06.journey-collect/v1", inputMode, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
// (the original replaces five typographic characters by ASCII and everything else outside printable ASCII by "?"; written here with character codes so that this file stays ASCII)
const clean = (t) => String(t ?? "").split("").map((c) => { const n = c.charCodeAt(0); return n === 0x2013 || n === 0x2014 ? "-" : n === 0xb7 ? "|" : n === 0xd7 ? "x" : n === 0x2192 ? "->" : n === 0x2026 ? "..." : ((n >= 32 && n <= 126) || n === 9 || n === 10 || n === 13 ? c : "?"); }).join("");
// The result file is written with every non-ASCII character (the dots and superscripts of the page's own labels) as a JSON escape, so that it stays ASCII.
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/workspacePanels.css",
  "src/studio/WorkspaceRails.tsx",
  "src/studio/nextSteps.css",
  "src/styles.css",
  "src/studio/takeoffClassification.css"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + tag + "/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width * (page.__scale ?? 1));
  assert.equal(bytes.readUInt32BE(20), vp.height * (page.__scale ?? 1));
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

const W = 240, H = 120;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><title>Synthetic pointer source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/><line x1="20" y1="100" x2="120" y2="100" stroke="#173b38" stroke-width="2"/><line x1="20" y1="20" x2="220" y2="20" stroke="#173b38" stroke-width="2"/></svg>';

// Every visible control must sit inside the screen and inside any clipping container, and be at least 24 x 24 CSS px (WCAG 2.2 AA minimum target size;
// a checkbox or radio is measured by its label when it has one, because the label is what a finger lands on).
const SCAN = () => {
  const vis = (el) => !!(el.offsetParent || el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden" && !el.closest("details:not([open])") && !el.closest("[aria-hidden=true]");
  const clipped = [], small = [], small44 = [], clippedReach = [];
  let controls = 0, widest = 0;
  // What a person can do about a clipped control: swipe the nearest scrollable ancestor that clips it, scroll the page, or nothing (hard-clipped: overflow hidden or clip with no scroller, or the screen edge with a page that cannot scroll sideways).
  const describe = (node) => node.tagName.toLowerCase() + (node.className && typeof node.className === "string" ? "." + node.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
  const horizontalReach = (el) => {
    const r = el.getBoundingClientRect();
    const outside = (box) => r.right > box.right + 1 || r.left < box.left - 1;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (a.clientWidth > 0 && /(hidden|clip|auto|scroll)/.test(cs.overflowX) && outside(a.getBoundingClientRect())) {
        return /(auto|scroll)/.test(cs.overflowX) && a.scrollWidth > a.clientWidth + 1 ? "swipe " + describe(a) : "HARD-CLIPPED by " + describe(a) + " (overflow-x " + cs.overflowX + ")";
      }
    }
    if (outside({ left: 0, right: innerWidth })) return document.documentElement.scrollWidth > innerWidth + 1 ? "page scroll" : "HARD-CLIPPED by the screen edge";
    return "inside";
  };
  for (const el of document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab]")) {
    if (!vis(el) || el.disabled) continue;
    const label = (el.getAttribute("aria-label") || el.textContent || el.placeholder || el.tagName).trim().slice(0, 28);
    const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue;
    controls += 1;
    widest = Math.max(widest, Math.round(r.right));
    let bad = r.right > innerWidth + 1 || r.left < -1;
    for (let anc = el.parentElement; !bad && anc && anc !== document.body; anc = anc.parentElement) {
      const cs = getComputedStyle(anc);
      if (/(hidden|clip)/.test(cs.overflowX) && anc.clientWidth > 0) { const ar = anc.getBoundingClientRect(); if (r.right > ar.right + 1 || r.left < ar.left - 1) bad = true; }
    }
    if (bad) { clipped.push(label + " [" + Math.round(r.left) + "," + Math.round(r.right) + "]"); clippedReach.push(label + " [" + Math.round(r.left) + "," + Math.round(r.right) + "] -> " + horizontalReach(el)); }
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label").getBoundingClientRect() : r;
    if (target.width < 24 || target.height < 24) small.push(label + " " + Math.round(target.width) + "x" + Math.round(target.height));
    if (target.width < 44 || target.height < 44) small44.push(label + " " + Math.round(target.width) + "x" + Math.round(target.height));
  }
  return { clipped: [...new Set(clipped)], clippedReach: [...new Set(clippedReach)], small: [...new Set(small)], small44Count: new Set(small44).size, small44First: [...new Set(small44)].slice(0, 12), controls, widestRight: widest, overflow: document.documentElement.scrollWidth - innerWidth, innerWidth, scrollWidth: document.documentElement.scrollWidth };
};
// Reachable by a tap: each control is brought to the middle of the screen and the topmost element at its centre point must be the control itself (or its label). The cited scan does not see a control hidden behind
// another element (its own recorded limit); a tap on a covered control lands on the cover.
const COVER = () => {
  const vis = (el) => !!(el.offsetParent || el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden" && !el.closest("details:not([open])") && !el.closest("[aria-hidden=true]");
  const covered = [], tooWide = [];
  let checked = 0;
  for (const el of document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab]")) {
    if (!vis(el) || el.disabled) continue;
    const r0 = el.getBoundingClientRect(); if (r0.width === 0 || r0.height === 0) continue;
    checked += 1;
    el.scrollIntoView({ block: "center", inline: "center" });
    const r = el.getBoundingClientRect();
    const label = (el.getAttribute("aria-label") || el.textContent || el.placeholder || el.tagName).trim().slice(0, 28);
    const top = document.elementFromPoint(Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1));
    const lab = el.closest("label");
    const hit = !!top && (top === el || el.contains(top) || (el.labels && [...el.labels].some((l) => l.contains(top))) || (lab && lab.contains(top)));
    if (!hit) {
      const tr = top ? top.getBoundingClientRect() : null;
      covered.push(label + " [" + Math.round(r.left) + "," + Math.round(r.top) + "," + Math.round(r.right) + "," + Math.round(r.bottom) + "] under " + (top ? top.tagName.toLowerCase() + (top.className && typeof top.className === "string" ? "." + top.className.trim().split(/\s+/).slice(0, 2).join(".") : "") + " [" + Math.round(tr.left) + "," + Math.round(tr.top) + "," + Math.round(tr.right) + "," + Math.round(tr.bottom) + "]" : "nothing"));
    }
    if (r.width > innerWidth) tooWide.push(label + " " + Math.round(r.width));
  }
  return { checked, coveredCount: new Set(covered).size, covered: [...new Set(covered)].slice(0, 16), tooWide: [...new Set(tooWide)] };
};
const SEQ = [["Drawings"], ["Takeoff"], ["Takeoff", "Quantities & components"], ["Design"], ["Design", "Architectural workspace"], ["Visualise"], ["Estimate"], ["Checks"], ["Settings"]];

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.mobile ? 2 : 1, hasTouch: true, isMobile: !!vp.mobile });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage(), errors = [];
    page.__scale = vp.mobile ? 2 : 1;
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const steps = [];
    const step = async (name, action) => {
      try { await action(); steps.push({ name, ok: true }); }
      catch (error) { steps.push({ name, ok: false, error: clean(String(error?.message ?? error).split("\n")[0]).slice(0, 260) }); }
    };
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, W, H]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const hit = async (x, y) => { if (inputMode === "tap") await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
    const tapNotes = [];
    const pointerAt = async (pt) => {
      const p = await toScreen(pt);
      // what is at the point the finger lands on (a tap on a point under a sticky bar or another element lands on that element)
      const under = await page.evaluate(([x, y]) => { const t = document.elementFromPoint(x, y); return t ? t.tagName.toLowerCase() + (typeof t.className === "string" && t.className ? "." + t.className.trim().split(/\s+/).slice(0, 2).join(".") : "") + " \"" + (t.getAttribute("aria-label") || t.textContent || "").trim().slice(0, 30) + "\"" : "nothing"; }, [p.x, p.y]);
      tapNotes.push({ plan: pt, at: [Math.round(p.x), Math.round(p.y)], viewportHeight: page.viewportSize().height, under });
      await hit(p.x, p.y); await page.waitForTimeout(300);
    };
    const pointer = async (target) => { await target.scrollIntoViewIfNeeded(); const box = await target.boundingBox(); assert.ok(box, "pointer target is visible"); await hit(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(500); };
    const click = async (name, opts = {}) => pointer(page.getByRole("button", { name, ...opts }).first());

    // 1. Journey: open a drawing, calibrate and trace a run (every step recorded; a failed step does not stop the run).
    await step("open a drawing", async () => { await openSyntheticDrawing(page, "u06-pointer.svg", SVG); });
    await step("Takeoff", async () => { await click("Takeoff", { exact: true }); await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(1500); await focusSheet(); });
    await step("known distance 10", async () => { await page.getByPlaceholder("e.g. 5.4").fill("10"); });
    await step("Pick two points", async () => { await click("Pick two points", { exact: true }); await focusSheet(); });
    await step("two taps on the scale bar", async () => { await pointerAt([20, 100]); await pointerAt([120, 100]); });
    await step("Lock scale", async () => {
      await click("Lock scale", { exact: true });
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15_000 });
    });
    await step("Run tool", async () => { await click(/^Run/); await focusSheet(); });
    await step("two taps along the run", async () => { await pointerAt([20, 20]); await pointerAt([220, 20]); });
    await step("Finish trace", async () => { await click("Finish trace", { exact: true }); await page.waitForTimeout(800); });
    await step("the run measures about 20 m", async () => {
      const length = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.lengthM));
      assert.equal(length.length, 1, "one run was traced");
      assert.ok(Math.abs(length[0] - 20) <= 0.4, "the traced run measures about 20 m: " + length[0]);
      found["measure"] = "scale locked and a " + length[0] + " m run traced";
    });
    await shot(page, vp.name, "01-after-measure.png", "state after the measuring steps");

    // 2. Price sheet: import, review, save.
    await step("Estimate", async () => { await click("Estimate", { exact: true }); });
    const section = page.locator('section[aria-label="Project price books"]');
    await step("Import price sheet", async () => { await pointer(section.getByRole("button", { name: "Import price sheet" })); });
    await step("choose the file and fill the form", async () => {
      await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixtures.aud));
      await page.waitForTimeout(700);
      await section.getByLabel("Price book name", { exact: true }).fill("Pointer price book");
      await section.getByLabel("Supplier", { exact: true }).fill("Pointer supplier");
      await section.getByLabel("Currency code", { exact: true }).fill("AUD");
      await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
      await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
      await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
      await section.getByLabel("Source reference", { exact: true }).fill("Synthetic pointer walk");
    });
    await step("Review import", async () => { await pointer(section.getByRole("button", { name: "Review import" })); await page.waitForTimeout(600); });
    await step("Save reviewed price book", async () => {
      await pointer(section.getByRole("button", { name: "Save reviewed price book" })); await page.waitForTimeout(1000);
      await section.getByRole("button", { name: /^Library \(1\)/ }).waitFor({ timeout: 10_000 });
      found["price sheet"] = "import, review and save; Library (1)";
    });

    // 3. Every screen: overflow, clipping and target size (recorded, not asserted).
    const report = [];
    for (const path of SEQ) {
      let reached = true, reachError = "";
      try { for (const l of path) { await click(l, { exact: true }); } } catch (error) { reached = false; reachError = clean(String(error?.message ?? error).split("\n")[0]).slice(0, 200); }
      const r = reached ? await page.evaluate(SCAN) : null;
      if (withShots && reached) await shot(page, vp.name, "screen-" + (report.length + 1) + "-" + path.join("-").replace(/[^A-Za-z0-9-]+/g, "").toLowerCase() + ".png", "scanned screen " + path.join(" > "));
      const cover = reached ? await page.evaluate(COVER) : null;
      report.push({ path: path.join(" > "), reached, reachError, ...(r ?? {}), cover });
      if (path[0] === "Settings") { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
    }
    const clean9 = report.filter((r) => r.reached && r.overflow <= 0 && r.clipped.length === 0 && r.small.length === 0).length;
    found["scan"] = clean9 + " of " + report.length + " screens clean at 24 px with no overflow and nothing clipped";
    evidence.scan = evidence.scan ?? [];
    evidence.scan.push({ viewport: vp.name, screens: report });
    try { await click("Estimate", { exact: true }); await shot(page, vp.name, "02-estimate-at-the-end.png", "Estimate at the end of the run"); } catch { /* recorded by the scan above */ }

    evidence.checks.push({ viewport: vp.name, inputMode, steps, found, tapNotes });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height, mobile: !!vp.mobile }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] steps ok " + steps.filter((s) => s.ok).length + " of " + steps.length + "; " + found["scan"]);
    await context.close();
  }
  evidence.result = "COLLECTED";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, asciiJson(evidence) + String.fromCharCode(10));
  console.log("U-06 COLLECTED " + tag);
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, asciiJson(evidence) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
