// DERIVED COPY (U-06 fixes, 2026-11-08) of proof/growth/2026-10-22-u06-touch-no-clipping/browser/u06-touch-no-clipping.mjs: "journey updated for real taps and a phone look". Exact change in diffs/u06-touch-no-clipping.mjs.diff. What differs, and why:
// (1) every action is a real touch tap (page.touchscreen.tap) instead of page.mouse.click, as the register text says and as the cited copy did before the refresh of 2026-10-26; the capture names and labels say "touch";
// (2) a third viewport, phone-390x844 (a real mobile viewport: isMobile, touch, device scale factor 2), runs the same journey as a LOOK: it is not evidence (the rules allow 1280x800 and 834x1112 only), what its scan finds is
//     recorded in evidence.phoneLook and printed but does not decide PASS or FAIL, a journey that stops there is recorded instead of thrown, and a capture of each scanned screen is taken at that size;
// (3) src/styles.css and src/studio/takeoffClassification.css join the provenance list; (4) the clean function is written with character codes and the result file with JSON escapes, so that this file and its result stay ASCII.
// The journey, the nine screens and the three scan rules (no page overflow, nothing clipped, every target at least 24 x 24 px) are the cited ones, and they still decide PASS or FAIL at 1280x800 and 834x1112.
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
const resultPath = join(browserDir, "u06-touch-no-clipping.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u06-touch-no-clipping/fixtures/";
const fixtures = { aud: "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
  { name: "phone-390x844", width: 390, height: 844, mobile: true, look: true },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u06.touch-no-clipping/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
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
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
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
  const clipped = [], small = [];
  for (const el of document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab]")) {
    if (!vis(el) || el.disabled) continue;
    const label = (el.getAttribute("aria-label") || el.textContent || el.placeholder || el.tagName).trim().slice(0, 28);
    const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue;
    let bad = r.right > innerWidth + 1 || r.left < -1;
    for (let anc = el.parentElement; !bad && anc && anc !== document.body; anc = anc.parentElement) {
      const cs = getComputedStyle(anc);
      if (/(hidden|clip)/.test(cs.overflowX) && anc.clientWidth > 0) { const ar = anc.getBoundingClientRect(); if (r.right > ar.right + 1 || r.left < ar.left - 1) bad = true; }
    }
    if (bad) clipped.push(label + " [" + Math.round(r.left) + "," + Math.round(r.right) + "]");
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label").getBoundingClientRect() : r;
    if (target.width < 24 || target.height < 24) small.push(label + " " + Math.round(target.width) + "x" + Math.round(target.height));
  }
  return { clipped: [...new Set(clipped)], small: [...new Set(small)], overflow: document.documentElement.scrollWidth - innerWidth };
};
const SEQ = [["Drawings"], ["Takeoff"], ["Takeoff", "Quantities & components"], ["Design"], ["Design", "Architectural workspace"], ["Visualise"], ["Estimate"], ["Checks"], ["Settings"]];

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
   try {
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
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, W, H]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const pointerAt = async (pt) => { const p = await toScreen(pt); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(300); };
    const pointer = async (target) => { await target.scrollIntoViewIfNeeded(); const box = await target.boundingBox(); assert.ok(box, "touch target is visible"); await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(500); };
    const click = async (name, opts = {}) => pointer(page.getByRole("button", { name, ...opts }).first());

    // 1. Touch journey: open a drawing, calibrate and trace a run with real touch taps.
    await openSyntheticDrawing(page, "u06-pointer.svg", SVG);
    await click("Takeoff", { exact: true });
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    await focusSheet();
    await page.getByPlaceholder("e.g. 5.4").fill("10");
    await click("Pick two points", { exact: true });
    await focusSheet();
    await pointerAt([20, 100]); await pointerAt([120, 100]);
    await click("Lock scale", { exact: true });
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15_000 });
    await click(/^Run/);
    await focusSheet();
    await pointerAt([20, 20]); await pointerAt([220, 20]);
    await click("Finish trace", { exact: true });
    await page.waitForTimeout(800);
    const length = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.lengthM));
    assert.equal(length.length, 1, "one run was traced with touch taps");
    assert.ok(Math.abs(length[0] - 20) <= 0.4, "the run traced by touch measures about 20 m: " + length[0]);
    await shot(page, vp.name, "01-measured-by-touch.png", "a drawing calibrated and a run traced with touch taps: about 20 m");
    found["measure by touch"] = "scale locked and a " + length[0] + " m run traced with touch taps";

    // 2. Price sheet by touch: import, review, save.
    await click("Estimate", { exact: true });
    const section = page.locator('section[aria-label="Project price books"]');
    await pointer(section.getByRole("button", { name: "Import price sheet" }));
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixtures.aud));
    await page.waitForTimeout(700);
    await section.getByLabel("Price book name", { exact: true }).fill("Pointer price book");
    await section.getByLabel("Supplier", { exact: true }).fill("Pointer supplier");
    await section.getByLabel("Currency code", { exact: true }).fill("AUD");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic pointer walk");
    const review = section.getByRole("button", { name: "Review import" });
    await pointer(review); await page.waitForTimeout(600);
    const save = section.getByRole("button", { name: "Save reviewed price book" });
    await pointer(save); await page.waitForTimeout(1000);
    await section.getByRole("button", { name: /^Library \(1\)/ }).waitFor({ timeout: 10_000 });
    found["price sheet by touch"] = "import, review and save with touch taps; Library (1)";

    // 3. Every screen: no overflow, nothing clipped, every target at least 24 px.
    const report = [];
    for (const path of SEQ) {
      for (const l of path) { await click(l, { exact: true }); }
      const r = await page.evaluate(SCAN);
      report.push({ path: path.join(" > "), overflow: r.overflow, clipped: r.clipped, small: r.small });
      if (!vp.look) assert.ok(r.overflow <= 0, path.join(" > ") + ": no horizontal page overflow (" + r.overflow + ")");
      if (!vp.look) assert.deepEqual(r.clipped, [], path.join(" > ") + ": no control is clipped by the screen or its container");
      if (!vp.look) assert.deepEqual(r.small, [], path.join(" > ") + ": every touch target is at least 24 x 24 px");
      if (vp.look) await shot(page, vp.name, "screen-" + report.length + "-" + path.join("-").replace(/[^a-z0-9]+/gi, "").toLowerCase() + ".png", "phone look: " + path.join(" > "));
      if (path[0] === "Settings") { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
    }
    found["no clipping, targets >= 24px"] = report.length + " screens clean";
    evidence.scan = evidence.scan ?? [];
    evidence.scan.push({ viewport: vp.name, screens: report });
    await click("Estimate", { exact: true });
    await shot(page, vp.name, "02-estimate-after-touch-import.png", "Estimate after the price sheet was imported with touch taps");

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + Object.keys(found).length + " checks");
    if (vp.look) {
      // A phone look is not evidence (the rules allow 1280x800 and 834x1112 only): what the scan finds is recorded and printed, and does not decide PASS or FAIL.
      const findings = report.flatMap((s) => [...s.clipped.map((x) => s.path + ": clipped " + x), ...s.small.map((x) => s.path + ": under 24 px " + x), ...(s.overflow > 0 ? [s.path + ": page overflow " + s.overflow] : [])]);
      evidence.phoneLook = { viewport: vp.name, journey: "completed", screens: report.length, findings };
      console.log("[" + vp.name + " LOOK] journey completed on " + report.length + " screens; " + findings.length + " finding(s)" + (findings.length ? ": " + findings.join(" | ") : ""));
    }
    await context.close();
   } catch (error) {
     if (!vp.look) throw error;
     evidence.phoneLook = { viewport: vp.name, journey: "stopped", failure: clean(error instanceof Error ? error.message : error).split(String.fromCharCode(10))[0] };
     console.log("[" + vp.name + " LOOK] the journey stopped: " + evidence.phoneLook.failure);
   }
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, asciiJson(evidence) + String.fromCharCode(10));
  console.log("U-06 PASS");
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
