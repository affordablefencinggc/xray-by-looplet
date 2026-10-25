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
const MEASURE_ONLY = process.argv.includes("--measure");
const resultPath = join(browserDir, MEASURE_ONLY ? "estimate-first-screen-before.json" : "estimate-first-screen.json");
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8080/";
const FIXTURE = "proof/growth/2026-10-25-estimate-first-screen/fixtures/estimate-first-screen.csv";
const fixtures = { "estimate-first-screen.csv": FIXTURE };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.estimate.first-screen/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/PriceBookPanel.tsx",
  "src/studio/sectionJumpTargets.ts",
  "src/studio/estimateFirstScreen.test.ts",
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

const prefix = MEASURE_ONLY ? "00-before-" : "";
async function shot(page, run, file, kind) {
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + prefix + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

// Estimate > Priced worksheet, first screen: how far down the priced lines (or the empty state that stands in for them) start, how much of
// them is on the first screen, and that every control the page already had is still reachable. --measure records the numbers only on the
// unchanged code (the "before" figures).
evidence.mode = MEASURE_ONLY ? "measure-only" : "acceptance";
evidence.measurements = [];
// Measured on the unchanged code (f72a01e2) with this harness in --measure mode: tests/before-measure.json, summarised in tests/before-numbers.json.
const BEFORE = MEASURE_ONLY ? {} : JSON.parse(readFileSync(join(packageDir, "tests", "before-numbers.json"), "utf8"));

const FIRST_SCREEN = () => {
  const winH = innerHeight, usableBottom = winH - 45;
  const section = document.querySelector('section[aria-label="Project price books"]');
  const central = document.querySelector(".workspace-central-content");
  let scroller = null;
  for (let n = section?.parentElement; n && n !== document.documentElement; n = n.parentElement) if (/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight) { scroller = n; break; }
  const pageTop = Math.round((scroller ?? central ?? document.body).getBoundingClientRect().top);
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
    return { top: Math.round(r.top), h: Math.round(r.height), visible: Math.max(0, Math.round(Math.min(r.bottom, clip.bottom) - Math.max(r.top, clip.top))), above: Math.round(r.top - pageTop) };
  };
  // the priced lines, or what stands in for them: the lines region once it exists, else the empty state or the first line card
  const lines = section?.querySelector(".price-empty, article.price-book-card");
  const region = section?.querySelector('section[aria-label="Priced lines"]');
  const review = [...(section?.querySelectorAll("h3") ?? [])].find((h) => h.textContent === "Review priced line");
  const jump = section?.querySelector("nav.section-jump");
  return {
    window: { w: innerWidth, h: winH }, pageTop, usableBottom, scroller: scroller ? (scroller.className || scroller.tagName) : null,
    lines: boxOf(lines), region: boxOf(region), review: boxOf(review?.parentElement ?? null), jump: boxOf(jump),
    lineCount: section?.querySelectorAll("article.price-book-card").length ?? 0,
    jumpButtons: [...(jump?.querySelectorAll("button") ?? [])].map((b) => b.textContent),
    order: ["Priced lines", "Draft quote", "Preliminaries and site allowances", "Supplier quote comparison"].map((l) => { const el = section?.querySelector('[aria-label="' + l + '"]'); return el ? Math.round(el.getBoundingClientRect().top + scrollY + (scroller?.scrollTop ?? 0)) : null; }),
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
    const measure = async (label) => { await page.waitForTimeout(700); await resetScroll(); const d = await page.evaluate(FIRST_SCREEN); evidence.measurements.push({ viewport: vp.name, label, ...d }); return d; };
    const settle = async () => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(1800); };
    const openEstimate = async () => {
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
      await page.waitForTimeout(800);
      return page.locator('section[aria-label="Project price books"]');
    };
    const note = (m) => "lines at y " + m.lines.top + ", " + m.lines.visible + " px of " + m.lines.h + " on the first screen, " + m.lines.above + " px above";

    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await settle();
    let section = await openEstimate();
    await section.getByRole("button", { name: /^Priced worksheet/ }).click();
    await page.waitForTimeout(600);

    // 1. The worksheet tab with no lines yet.
    let m = await measure("worksheet tab, no lines");
    found["no lines"] = note(m);
    await shot(page, vp.name, "01-worksheet-no-lines.png", "Estimate > Priced worksheet with no lines yet, as the tab opens");
    if (!MEASURE_ONLY) {
      assert.ok(m.region, "the priced lines are one labelled region");
      assert.ok(m.lines.top <= BEFORE[vp.name].empty.top - 400, "the lines start at least 400 px higher than before: " + m.lines.top + " vs " + BEFORE[vp.name].empty.top);
      assert.ok(m.lines.visible >= 60, "some of the lines region is on the first screen: " + m.lines.visible);
      assert.ok(m.order[0] !== null && m.order[0] < m.order[1] && m.order[0] < m.order[2] && m.order[0] < m.order[3], "the lines come before the draft quote, the preliminaries and the supplier comparison: " + m.order);
      assert.equal(m.jumpButtons[0], "Draft quote", "the Go to row still starts with the sections it always had: " + m.jumpButtons);
      assert.ok(m.jump.top > m.region.top, "the Go to row sits under the lines, above the sections it jumps to: " + m.jump.top + " vs " + m.region.top);
    }

    // 2. Import a price sheet, choose a rate: the review form is the first thing under the Go to row.
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, FIXTURE));
    await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-25");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic estimate first screen sheet");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(900);
    await section.getByText("Browse 3 rates and source details").click();
    await page.waitForTimeout(250);
    await section.getByRole("button", { name: "Use rate" }).nth(0).click();
    await page.waitForTimeout(500);
    await section.getByLabel("Quantity (ea)", { exact: true }).fill("2");
    m = await measure("review form");
    found["review form"] = m.review ? "review form at y " + m.review.top + ", " + m.review.visible + " px of " + m.review.h + " on the first screen" : "no review form";
    await shot(page, vp.name, "02-review-priced-line.png", "After Use rate: the Review priced line form");
    if (!MEASURE_ONLY) {
      assert.ok(m.review && m.review.visible >= 120, "the review form is on the first screen after Use rate: " + JSON.stringify(m.review));
    }
    await section.getByRole("button", { name: "Add reviewed priced line" }).click();
    await page.waitForTimeout(800);
    for (let i = 1; i < 3; i++) {
      await section.getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(300);
      await section.getByText("Browse 3 rates and source details").click(); await page.waitForTimeout(250);
      await section.getByRole("button", { name: "Use rate" }).nth(i).click(); await page.waitForTimeout(400);
      await section.getByLabel("Quantity (ea)", { exact: true }).fill(String(i + 2)); await page.waitForTimeout(300);
      await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(800);
    }

    // 3. The worksheet tab with three lines.
    m = await measure("worksheet tab, three lines");
    assert.equal(m.lineCount, 3, "three priced lines: " + m.lineCount);
    found["three lines"] = note(m);
    await shot(page, vp.name, "03-worksheet-three-lines.png", "Estimate > Priced worksheet with three priced lines, as the tab opens");
    if (MEASURE_ONLY) {
      evidence.checks.push({ viewport: vp.name, found }); evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
      console.log("[" + vp.name + "] " + JSON.stringify(found)); await context.close(); continue;
    }
    const empty = BEFORE[vp.name].empty, withLines = BEFORE[vp.name].lines;
    assert.ok(m.lines.top <= withLines.top - 400, "with three lines the first line starts at least 400 px higher: " + m.lines.top + " vs " + withLines.top);
    assert.ok(m.lines.visible >= 150, "the first line is on the first screen: " + m.lines.visible);
    const linesTop = m.lines.top;

    // 4. Every control is still reachable: the Go to row reaches each section, and a real mouse wheel brings the lines back to the top.
    const labels = m.jumpButtons;
    for (const need of ["Draft quote", "Preliminaries", "Supplier comparison"]) assert.ok(labels.includes(need), "the Go to row still lists " + need + ": " + labels);
    await section.locator("nav.section-jump").scrollIntoViewIfNeeded();
    await section.locator("nav.section-jump").getByRole("button", { name: "Preliminaries", exact: true }).click();
    await page.waitForTimeout(500);
    const centralTop = await page.evaluate(() => Math.round(document.querySelector(".workspace-central-content").getBoundingClientRect().top));
    const deep = await page.evaluate(() => Math.round(document.querySelector('[aria-label="Preliminaries and site allowances"]').getBoundingClientRect().top));
    assert.ok(deep <= centralTop + 40, "Preliminaries jump brings its section to the top: " + deep + " vs " + centralTop);
    await shot(page, vp.name, "04-jumped-to-preliminaries.png", "After the Preliminaries jump: the sections below the lines are reachable");
    const away = await page.evaluate(() => Math.round(document.querySelector('[aria-label="Priced lines"]').getBoundingClientRect().bottom));
    assert.ok(away < centralTop + 5, "the lines are scrolled away after that jump: " + away);
    const box = await page.locator(".workspace-central-content").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, -900); await page.waitForTimeout(60); }
    await page.waitForTimeout(500);
    const back = await page.evaluate(() => Math.round(document.querySelector('[aria-label="Priced lines"]').getBoundingClientRect().top));
    assert.ok(back > centralTop && back < centralTop + 700, "scrolling up with the mouse wheel brings the lines back into view: " + back);
    await shot(page, vp.name, "05-scrolled-back-to-priced-lines.png", "After scrolling back up with the mouse wheel: the priced lines");

    // 5. The export button and the subtotals follow the lines; the CSV downloads; a line can still be removed with real clicks.
    const [download] = await Promise.all([page.waitForEvent("download"), section.getByRole("button", { name: "Export priced worksheet CSV" }).click()]);
    assert.equal(download.suggestedFilename(), "project-priced-worksheet.csv");
    assert.ok(await section.getByRole("heading", { name: "Worksheet subtotals" }).isVisible(), "the subtotals are there");
    const lastLine = section.locator("article.price-book-card").last();
    await lastLine.getByText("Remove this priced line").click();
    await lastLine.getByRole("button", { name: "Confirm remove priced line" }).click();
    await page.waitForTimeout(900);
    assert.equal(await section.locator("article.price-book-card").count(), 2, "removing a line leaves two");

    // 6. The lines are where they were after a reload.
    await page.reload({ waitUntil: "domcontentloaded" }); await settle();
    section = await openEstimate();
    await section.getByRole("button", { name: /^Priced worksheet/ }).click();
    m = await measure("after reload, two lines");
    assert.equal(m.lineCount, 2, "the two saved lines are still there after a reload: " + m.lineCount);
    // The "Reviewed rate applied" notice and the save-status line above the lines are gone after a reload, so the lines start no lower than before.
    assert.ok(m.lines.top <= linesTop && m.lines.visible >= 150, "after a reload the lines start no lower and the first one is on the first screen: " + m.lines.top + " vs " + linesTop + ", " + m.lines.visible + " px visible");
    found["controls"] = "the Go to row sits under the lines and still reaches Draft quote, Preliminaries and Supplier comparison; a real mouse wheel brings the lines back; export downloads project-priced-worksheet.csv; subtotals present; one line removed with real clicks; two lines and their place survive a reload";

    evidence.checks.push({ viewport: vp.name, found, before: BEFORE[vp.name], after: { empty: { top: evidence.measurements.find((x) => x.viewport === vp.name && x.label === "worksheet tab, no lines").lines.top }, linesTop } });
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
  console.log(MEASURE_ONLY ? "Estimate first screen measured" : "Estimate first screen PASS");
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
