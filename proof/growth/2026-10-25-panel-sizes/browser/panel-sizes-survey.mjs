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
const resultPath = join(browserDir, "panel-sizes-survey.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.panel-sizes.survey/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src"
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


// Read-only survey: how much of the working surface (plan, 3D canvas, table) is on the first screen on each main screen, and what sits above it.
const FIXTURE = "proof/growth/2026-10-25-plan-trace-locked-scale/fixture/Synthetic-Unscaled-Plan.pdf";
const fixture = readFileSync(join(repoRoot, FIXTURE));
evidence.fixtures = { "Synthetic-Unscaled-Plan.pdf": { path: FIXTURE, sha256: sha(fixture) } };
evidence.surveys = [];
const BAR_Y = 109, BAR_PT = 400, BAR_M = 10, PAGE = { w: 1191, h: 842 };

/** Page-side measurement: the surface candidates on the current screen, how much of each is visible on the first screen, and what is above. */
const SURVEY = () => {
  const winH = innerHeight, winW = innerWidth;
  const usableBottom = winH - 45; // the fixed Diagnostics / Live assistant bar
  const rect = (el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) }; };
  const clipOf = (el) => {
    let top = 0, bottom = usableBottom, node = el.parentElement;
    while (node && node !== document.documentElement) {
      const cs = getComputedStyle(node);
      if (/(auto|scroll|hidden)/.test(cs.overflowY)) { const r = node.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
      node = node.parentElement;
    }
    return { top: Math.round(top), bottom: Math.round(bottom) };
  };
  const scroller = document.querySelector(".workspace-central-content");
  const pageTop = scroller ? Math.round(scroller.getBoundingClientRect().top) : 0;
  const visible = (r, clip) => Math.max(0, Math.min(r.bottom, clip.bottom) - Math.max(r.top, clip.top));
  const candidates = [...document.querySelectorAll("canvas, svg.architect-plan, .document-preview-viewport, .live-wireframe-panes, table")]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 120 && r.height > 80 && getComputedStyle(el).visibility !== "hidden" && el.closest("[hidden]") === null; })
    .map((el) => {
      const r = rect(el), clip = clipOf(el);
      const above = [...document.querySelectorAll("h1, h2, h3, summary, .pane-heading-row, .live-wireframe-controls, .adjustable-top-row")]
        .filter((h) => { const hr = h.getBoundingClientRect(); return hr.height > 8 && hr.width > 8 && hr.bottom <= r.top + 2 && hr.top >= pageTop - 4 && !el.contains(h); })
        .map((h) => ({ text: (h.innerText || h.getAttribute("aria-label") || h.className || "").replace(/\s+/g, " ").trim().slice(0, 48), top: Math.round(h.getBoundingClientRect().top), h: Math.round(h.getBoundingClientRect().height) }))
        .slice(-8);
      const heading = [...document.querySelectorAll("h1, h2, h3")].filter((h) => h.getBoundingClientRect().bottom <= r.top + 2 && !el.contains(h)).map((h) => h.innerText.replace(/\s+/g, " ").trim().slice(0, 60)).pop() ?? "";
      return { inCentre: scroller ? scroller.contains(el) : false, heading, tag: el.tagName.toLowerCase(), cls: String(el.className?.baseVal ?? el.className).slice(0, 48), label: el.getAttribute("aria-label") ?? "", ...r, visibleOnFirstScreen: Math.round(visible(r, clip)), clip, panelsAbove: Math.max(0, r.top - pageTop), above };
    })
    .sort((x, y) => y.w * y.h - x.w * x.h);
  // The main column's own stack of blocks (top two levels), in page order, with their heights and the first words of text in each.
  const stack = [];
  const walk = (el, depth) => {
    for (const c of el.children) {
      const b = c.getBoundingClientRect();
      if (b.height < 24 || b.width < 40 || getComputedStyle(c).display === "none" || c.hidden) continue;
      const text = (c.innerText || c.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 44);
      stack.push({ depth, tag: c.tagName.toLowerCase(), cls: String(c.className?.baseVal ?? c.className).slice(0, 34), offset: Math.round(b.top - pageTop), h: Math.round(b.height), w: Math.round(b.width), text });
      if (depth < 1 && b.height > 60) walk(c, depth + 1);
    }
  };
  if (scroller) walk(scroller, 0);
  return { stack: stack.slice(0, 30), window: { w: winW, h: winH }, pageArea: scroller ? rect(scroller) : null, centreContentHeight: scroller ? scroller.scrollHeight : null, pageTop, usableBottom, candidates: candidates.slice(0, 5) };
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
    const surveyHere = async (id, title, wanted) => {
      await page.waitForTimeout(1200);
      await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; });
      await page.waitForTimeout(500);
      const data = await page.evaluate(SURVEY);
      const centre = data.candidates.filter((c) => c.inCentre), side = data.candidates.filter((c) => !c.inCentre);
      const top = wanted ? centre.find((c) => wanted.test(c.tag + " " + c.cls + " " + c.label)) ?? centre[0] : centre[0];
      evidence.surveys.push({ viewport: vp.name, id, title, ...data, surface: top ?? null, sidePanel: side[0] ?? null });
      found[id] = (top ? top.w + "x" + top.h + " at y " + top.top + "; " + top.visibleOnFirstScreen + " px visible on the first screen; " + top.panelsAbove + " px of panels above" : "no working surface in the main column (its content is " + data.centreContentHeight + " px tall)") + (side[0] ? " | side panel: " + side[0].w + "x" + side[0].h + " at y " + side[0].top + ", " + side[0].visibleOnFirstScreen + " px visible" : "");
      return data;
    };
    const click = async (name, exact = true) => { await page.getByRole("button", { name: exact ? name : new RegExp("^" + name), exact }).first().click(); await page.waitForTimeout(900); };
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + (x / w) * r.width, y: r.top + (y / h) * r.height }; }, [x, y, PAGE.w, PAGE.h]);
    const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250); };

    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Synthetic-Unscaled-Plan.pdf", mimeType: "application/pdf", buffer: fixture });
    await page.waitForTimeout(3500);

    // Takeoff > Measure, before and after the scale is locked (the plan is what a person measures on).
    await click("Takeoff");
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
    await surveyHere("takeoff-measure-before-scale", "Takeoff > Measure, scale not set yet", /canvas|document-preview/);
    await shot(page, vp.name, "01-takeoff-measure.png", "Takeoff > Measure as it opens, before the scale is set: what is on the first screen and how much of the plan");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
    await click("Pick two points");
    await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350);
    await tap([100, BAR_Y]); await tap([100 + BAR_PT, BAR_Y]);
    await click("Lock scale");
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
    await surveyHere("takeoff-measure-after-scale", "Takeoff > Measure, scale locked", /canvas|document-preview/);

    // Visualise > 3D viewer with a model built from the plan.
    await click("Visualise");
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
    await page.waitForTimeout(1500);
    const liveStatus = await page.locator("section.live-wireframe").getAttribute("data-live-status");
    found["visualise status"] = liveStatus;
    await surveyHere("visualise-3d", "Visualise > 3D viewer (model built: status " + liveStatus + ")", /live-wireframe-panes|canvas/);
    await shot(page, vp.name, "02-visualise-3d-viewer.png", "Visualise > 3D viewer as it opens with the model built: what is on the first screen and how much of the 3D canvas");

    // Design > Architectural workspace > Drawing studio.
    await click("Design");
    await click("Architectural workspace");
    await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);
    await surveyHere("design-studio", "Design > Architectural workspace > Drawing studio", /architect-plan/);
    await shot(page, vp.name, "03-design-drawing-studio.png", "Design > Architectural workspace as it opens: what is on the first screen and how much of the plan and the 3D model");
    await click("Source annotations", false).catch(() => {});
    await surveyHere("design-source-annotations", "Design > Source annotations", /canvas|document-preview/);

    // Estimate.
    const BLOCKS = () => {
      const centre = document.querySelector(".workspace-central-content"), top = centre.getBoundingClientRect().top;
      const blocks = [...centre.querySelectorAll("h2, h3, summary")].map((h) => { const r = h.getBoundingClientRect(); return { tag: h.tagName.toLowerCase(), text: h.innerText.replace(/\s+/g, " ").trim().slice(0, 48), offset: Math.round(r.top - top), h: Math.round(r.height) }; }).filter((b) => b.h > 8 && b.text);
      const sheet = blocks.find((b) => /no priced line|priced worksheet/i.test(b.text) && b.tag !== "summary");
      return { pageArea: { top: Math.round(top), h: Math.round(centre.getBoundingClientRect().height), w: Math.round(centre.getBoundingClientRect().width) }, contentHeight: centre.scrollHeight, blocks, pricedLinesStartAt: sheet ? sheet.offset : null };
    };
    const blocksHere = async (id, title) => {
      await page.waitForTimeout(1200);
      await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; });
      await page.waitForTimeout(400);
      const data = await page.evaluate(BLOCKS);
      evidence.surveys.push({ viewport: vp.name, id, title, ...data });
      found[id] = data.pricedLinesStartAt === null ? "no priced-lines block on this tab; " + data.contentHeight + " px of content" : "the priced lines start " + data.pricedLinesStartAt + " px below the top of the page area (" + data.pageArea.h + " px tall); " + data.contentHeight + " px of content";
    };
    await click("Estimate");
    await blocksHere("estimate-library", "Estimate > Costs & pricing > Library (the tab it opens on)");
    await shot(page, vp.name, "04-estimate-first-screen.png", "Estimate as it opens: price books in the main column, the measured plan and model in the side panel");
    await click("Priced worksheet", false);
    await blocksHere("estimate-worksheet", "Estimate > Costs & pricing > Priced worksheet (no lines yet)");
    await shot(page, vp.name, "05-estimate-priced-worksheet-tab.png", "Estimate > Priced worksheet tab as it opens: the panels that sit above the priced lines");

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found, null, 1).slice(0, 1400));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.source.changes = evidence.source.changes ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Panel sizes survey recorded");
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
