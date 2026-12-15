import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "x06-source-region-uncertainty.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-x06-source-region-uncertainty/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.x06.source-region-uncertainty/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/construction/aiMaterials.ts",
  "src/studio/AiMaterialReviewPanel.tsx",
  "src/studio/AiEvidenceRegion.tsx",
  "src/studio/ProjectMaterialsPanel.tsx"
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

async function importBook(page, section, file, { name, currency, reference }) {
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, file));
  await page.waitForTimeout(600);
  await section.getByLabel("Price book name", { exact: true }).fill(name);
  await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await section.getByLabel("Currency code", { exact: true }).fill(currency);
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
  await section.getByLabel("Source reference", { exact: true }).fill(reference);
  await section.getByRole("button", { name: "Review import" }).click();
  await page.waitForTimeout(500);
  await section.getByRole("button", { name: "Save reviewed price book" }).click();
  await page.waitForTimeout(900);
}

async function priceFirstRate(page, section, bookName, quantity) {
  await section.getByRole("button", { name: /^Library/ }).click();
  await page.waitForTimeout(300);
  const card = section.locator("article", { hasText: bookName });
  await card.getByText(/^Browse 1 rates/).click();
  await page.waitForTimeout(250);
  await card.getByRole("button", { name: "Use rate" }).first().click();
  await page.waitForTimeout(400);
  await section.getByLabel("Quantity (ea)", { exact: true }).fill(quantity);
  await page.waitForTimeout(300);
  await section.getByRole("button", { name: "Add reviewed priced line" }).click();
  await page.waitForTimeout(800);
}

async function stored(page, jobId) {
  return page.evaluate(async (id) => {
    const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
    const s = readBrowserPriceBooks(id), l = s.value;
    return {
      blocked: s.blocked, error: s.error, revision: l.revision, lines: l.worksheet.length,
      conversions: (l.conversions ?? []).map((c) => ({ from: c.from, to: c.to, rate: c.rate, source: c.source, effectiveDate: c.effectiveDate, reviewedBy: c.reviewedBy })),
    };
  }, jobId);
}

async function openEstimate(page) {
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
  return page.locator('section[aria-label="Project price books"]');
}


const quotesJson = (page, id) => page.evaluate(async (jobId) => {
  const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
  return JSON.stringify(readBrowserPriceBooks(jobId).value.issuedQuotes ?? []);
}, id);

// A synthetic one-page PDF drawn here: two labelled regions at known positions (fractions of the page from its top-left).
const tmp = mkdtempSync(join(tmpdir(), "xray-x06-"));
const PAGE = { w: 595, h: 842 };
const BOXES = [{ x: 0.1, y: 0.15, width: 0.3, height: 0.08 }, { x: 0.5, y: 0.4, width: 0.2, height: 0.1 }];
async function makePdf() {
  const pdf = await PDFDocument.create(), page = pdf.addPage([PAGE.w, PAGE.h]), font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText("QA D01 PAIR", { x: 0.1 * PAGE.w + 6, y: PAGE.h - (0.15 + 0.05) * PAGE.h, size: 18, font });
  page.drawText("QA D02", { x: 0.5 * PAGE.w + 6, y: PAGE.h - (0.4 + 0.06) * PAGE.h, size: 18, font });
  const path = join(tmp, "QA-synthetic-source.pdf");
  writeFileSync(path, await pdf.save());
  return path;
}
const fixtureResult = JSON.parse(readFileSync(join(repoRoot, "proof/audit/IW-AI-MATERIALS/fixture-result.json"), "utf8"));
const proposals = [
  { ...fixtureResult.proposals[0], evidence: { ...fixtureResult.proposals[0].evidence, box: BOXES[0], quote: "QA D01 PAIR" }, confidence: 0.82 },
  { ...fixtureResult.proposals[1], label: "QA fixture second door", evidence: { ...fixtureResult.proposals[1].evidence, box: BOXES[1], quote: "QA D02" }, confidence: null },
];
const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const idle = (page, ms = 800) => page.waitForTimeout(ms);

async function gotoReview(page) {
  await page.getByRole("button", { name: "Takeoff", exact: true }).click();
  await idle(page, 1200);
  await page.getByRole("button", { name: /Quantities . components/ }).first().click();
  await idle(page, 1200);
  await page.getByRole("button", { name: "Project material takeoff" }).first().click();
  await idle(page, 1200);
}

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  const pdfPath = await makePdf();
  evidence.fixture = { path: "generated at run time", sha256: sha256(readFileSync(pdfPath).toString("latin1")), synthetic: true, boxes: BOXES };
  evidence.regions = [];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [], posts = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.route("**/api/material-ai", async (route) => {
      const req = route.request();
      if (req.method() === "GET") return route.fulfill({ json: { provider: "Gemini", model: "gemini-test-fixture", configured: true, available: true, message: "Deterministic test fixture" } });
      const raw = req.postData(), body = JSON.parse(raw);
      posts.push({ bytes: raw.length, images: body.images.length, page: body.page });
      const run = { schema: "xray.ai-materials/v1", id: body.requestId, sourceSha256: body.sourceSha256, page: body.page, inventoryRevision: body.inventoryRevision,
        provider: "Gemini (deterministic fixture)", model: "gemini-test-fixture", createdAt: new Date().toISOString(), requestDigest: sha256(raw),
        imageHashes: body.images.map((i) => i.sha256), result: { ...fixtureResult, proposals }, decisions: [] };
      return route.fulfill({ json: { run } });
    });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await idle(page, 2500);
    // The person opens their own PDF as the active drawing, then registers it as the architectural source in the material takeoff.
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
    await chooser.setFiles(pdfPath);
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary !== null && s.lastSavedJobRevision === s.job.revision && s.persistenceError === null; }, null, { timeout: 60000 });
    await idle(page, 1500);
    await gotoReview(page);
    await page.getByRole("button", { name: "Source documents", exact: true }).click();
    await idle(page, 800);
    await page.getByLabel("Active drawing discipline", { exact: true }).selectOption("Architectural");
    const regBtn = page.getByRole("button", { name: /^Register active drawing$|^Active drawing already registered$/ });
    await regBtn.waitFor({ timeout: 30000 });
    if (await regBtn.isEnabled()) await regBtn.click();
    await idle(page, 2500);
    await page.getByRole("button", { name: "AI review", exact: true }).click();
    await idle(page, 1000);
    const send = page.getByRole("button", { name: /Send selected sheet to Gemini/ });
    await send.waitFor({ timeout: 30000 });
    await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => /Send selected sheet to Gemini/.test(x.textContent || "")); return b && !b.disabled; }, null, { timeout: 30000 });
    await send.click();
    await page.getByText("QA fixture door - not a project quantity").waitFor({ timeout: 60000 });
    assert.equal(posts.length, 1, "one request, carrying the rendered sheet image");
    assert.ok(posts[0].images >= 1);

    const card = (label) => page.locator("article, li, section, div", { has: page.getByText(label, { exact: true }) }).last();
    const first = page.locator("blockquote", { hasText: "QA D01 PAIR" }).first().locator("xpath=ancestor::*[.//button[normalize-space()='View drawing region']][1]");
    const second = page.locator("blockquote", { hasText: "QA D02" }).first().locator("xpath=ancestor::*[.//button[normalize-space()='View drawing region']][1]");
    const t1 = clean(await first.innerText()), t2 = clean(await second.innerText());
    assert.match(t1, /Model confidence 82% - uncalibrated/, "uncertainty is kept and labelled: " + t1);
    assert.match(t1, /Unresolved: Hardware not specified in this fixture/);
    assert.match(t1, /QA D01 PAIR/);
    assert.match(t2, /No confidence estimate/, "a proposal with no confidence says so instead of inventing one: " + t2);
    await first.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-proposals-keep-quote-and-uncertainty.png", "two proposals: the first shows its source quote, 82 percent model confidence labelled uncalibrated and its unresolved item; the second shows no confidence estimate", null);

    // The exact region: the overlay sits on the original page at the proposal's own box, for each proposal.
    for (const [index, container] of [first, second].entries()) {
      await container.getByRole("button", { name: "View drawing region" }).click();
      const overlay = page.locator("[data-ai-evidence-region]");
      await overlay.waitFor({ timeout: 30000 });
      await idle(page, 1200);
      const measured = await page.evaluate(() => {
        const o = document.querySelector("[data-ai-evidence-region]").getBoundingClientRect();
        const host = document.querySelector(".project-material-preview");
        const surface = [...host.querySelectorAll("canvas, svg, img")].map((el) => ({ el, r: el.getBoundingClientRect() })).sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)[0];
        const s = surface.r;
        return { overlay: [o.x, o.y, o.width, o.height], surface: [s.x, s.y, s.width, s.height], tag: surface.el.tagName };
      });
      const [ox, oy, ow, oh] = measured.overlay, [sx, sy, sw, sh] = measured.surface;
      const got = { x: (ox - sx) / sw, y: (oy - sy) / sh, width: ow / sw, height: oh / sh }, want = BOXES[index];
      for (const key of ["x", "y", "width", "height"]) assert.ok(Math.abs(got[key] - want[key]) < 0.012, "proposal " + (index + 1) + " region " + key + " " + got[key].toFixed(4) + " vs " + want[key]);
      evidence.regions.push({ viewport: vp.name, proposal: index + 1, expected: want, measuredFractions: Object.fromEntries(Object.entries(got).map(([k, v]) => [k, Number(v.toFixed(4))])) });
      await shot(page, vp.name, "0" + (index + 2) + "-region-" + (index + 1) + "-on-the-source-page.png", "proposal " + (index + 1) + ": the overlay sits on its quoted text on the original page at the proposal's own region", null);
      await page.keyboard.press("Escape");
      await idle(page, 600);
      if (await page.locator("[data-ai-evidence-region]").count()) await page.getByRole("button", { name: /close/i }).first().click().catch(() => {});
      await idle(page, 400);
    }

    // The region and uncertainty are kept with the proposal: after a reload they are still there and still point at the same region.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await idle(page, 2500);
    await gotoReview(page);
    await page.getByRole("button", { name: "AI review", exact: true }).click();
    await idle(page, 1500);
    await page.getByText("QA fixture door - not a project quantity").waitFor({ timeout: 30000 });
    const again = page.locator("blockquote", { hasText: "QA D01 PAIR" }).first().locator("xpath=ancestor::*[.//button[normalize-space()='View drawing region']][1]");
    assert.match(clean(await again.innerText()), /Model confidence 82%/, "the saved proposal keeps its confidence after a reload");
    await again.getByRole("button", { name: "View drawing region" }).click();
    await page.locator("[data-ai-evidence-region]").waitFor({ timeout: 30000 });
    await idle(page, 1200);
    await shot(page, vp.name, "04-after-reload-region-still-shown.png", "after a reload the saved proposal still shows its region on the original page", null);

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, aiRequests: posts.length, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] both proposals keep quote, region and uncertainty; regions measured on the page match; kept after reload; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("X-06 PASS: suggested objects keep their source region and uncertainty, shown on the original page and after a reload, at both viewports; 8 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /x06-source-region-uncertainty\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
