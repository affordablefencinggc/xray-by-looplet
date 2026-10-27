import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { installProvider, call, openAssistant, send, answerPrompts, storedDesign, openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "x07-layout-proposal-review.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-x07-layout-proposal-review/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.x07.layout-proposal-review/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], expectedEnvironmentResponses: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/ArchitectAi.tsx",
  "src/studio/architect/layoutAi.ts",
  "src/studio/architect/layoutTransport.ts",
  "proof/growth/2026-10-22-x-assistant-fixture/fixture.mjs"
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

const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const idle = (page, ms = 800) => page.waitForTimeout(ms);
const ENVELOPE = { width: 9000, depth: 6000 };
const LAYOUT = { name: "Synthetic studio layout", assumptions: ["Circulation between the workshop and the entrance is unresolved.", "Egress widths are not checked."],
  walls: [{ a: [0, 0], b: [9000, 0] }, { a: [9000, 0], b: [9000, 6000] }, { a: [9000, 6000], b: [0, 6000] }, { a: [0, 6000], b: [0, 0] }],
  openings: [], rooms: [{ name: "Studio", point: [4500, 3000] }] };

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.reviews = [];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [], requests = [], expectedResponses = [];
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("response", (response) => {
      if (response.status() < 400) return;
      const path = new URL(response.url()).pathname;
      if (response.status() === 404 && path === "/api/auth/get-session") expectedResponses.push({ status: 404, path });
      else errors.push("http: " + response.status() + " " + path);
    });
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
    await page.route("**/api/material-ai", (route) => route.fulfill({ json: { provider: "Gemini", model: "gemini-test-fixture", configured: true, available: true, message: "Deterministic test fixture" } }));
    await page.route("**/api/architect-ai", async (route) => {
      const raw = route.request().postData(), body = JSON.parse(raw);
      requests.push({ width: body.width, depth: body.depth, brief: body.brief.slice(0, 40), designRevision: body.designRevision });
      const run = { schema: "xray.architect-ai/v1", id: body.requestId, projectId: body.projectId, designRevision: body.designRevision, result: LAYOUT,
        provider: "Gemini (deterministic fixture)", model: "gemini-test-fixture", requestDigest: sha256(raw) };
      return route.fulfill({ json: { run } });
    });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    await idle(page, 2500);
    await page.getByRole("button", { name: "Design", exact: true }).click();
    await idle(page, 2500);
    // An authored design to protect: the sample demonstration design, loaded with a real click.
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
    await idle(page, 1500);
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await idle(page, 2000);
    const design = async () => storedDesign(page, jobId);
    const stats = async () => { const raw = await design(); const j = raw ? JSON.parse(raw) : null; return j ? { revision: j.revision, walls: j.walls.length, rooms: j.roomTags.length } : null; };
    const authored = await design();
    const authoredStats = await stats();
    assert.ok(authoredStats && authoredStats.walls > LAYOUT.walls.length, "a demonstration design with more walls than the proposal is authored: " + JSON.stringify(authoredStats));

    await page.getByRole("button", { name: "AI layout", exact: true }).click();
    await idle(page, 1500);
    assert.match(clean(await page.locator(".arch-ai").innerText()), /Nothing changes until you review and apply it\./, "before a proposal the panel says nothing changes");
    await page.getByRole("button", { name: "Generate AI proposal" }).waitFor();
    await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => /Generate AI proposal/.test(x.textContent || "")); return b && !b.disabled; }, null, { timeout: 30000 });
    await page.getByRole("button", { name: "Generate AI proposal" }).click();
    const preview = page.locator('svg[aria-label="AI layout proposal preview"]');
    await preview.waitFor({ timeout: 30000 });
    await idle(page, 800);
    assert.equal(requests.length, 1, "one request, only the brief and the envelope");
    assert.deepEqual([requests[0].width, requests[0].depth], [ENVELOPE.width, ENVELOPE.depth]);

    // Reviewable on its own, and the authored design is untouched while it is reviewed.
    const reviewText = clean(await page.locator(".arch-ai-review").innerText());
    assert.match(reviewText, /Review before applying/);
    assert.match(reviewText, /Circulation between the workshop and the entrance is unresolved\./, "the model's assumptions are listed");
    assert.match(reviewText, /Apply reviewed proposal to this level/);
    const shapes = await preview.evaluate((el) => el.querySelectorAll("line, path, polyline, rect").length);
    assert.ok(shapes >= 4, "the preview draws the proposed walls: " + shapes);
    // The authored design for the level is drawn beside the proposal, on the same extents.
    const current = page.locator('svg[aria-label="Current design for this level, unchanged"]');
    await current.waitFor({ timeout: 10000 });
    const sides = await page.evaluate(() => { const r = (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }; const c = document.querySelector('svg[aria-label="Current design for this level, unchanged"]'), q = document.querySelector('svg[aria-label="AI layout proposal preview"]');
      return { current: r(c), proposed: r(q), currentViewBox: c.getAttribute("viewBox"), proposedViewBox: q.getAttribute("viewBox"), currentShapes: c.querySelectorAll("line, path, polyline, rect").length, caption: c.closest("figure").innerText }; });
    assert.ok(sides.current[0] + sides.current[2] <= sides.proposed[0] + 2, "the current design is to the left of the proposal: " + JSON.stringify(sides));
    assert.ok(Math.abs(sides.current[1] - sides.proposed[1]) < 3 && Math.abs(sides.current[3] - sides.proposed[3]) < 3, "side by side at the same height");
    assert.equal(sides.currentViewBox, sides.proposedViewBox, "the two drawings share their extents so they compare directly");
    assert.ok(sides.currentShapes >= authoredStats.walls, "the current design is drawn: " + sides.currentShapes);
    assert.match(clean(sides.caption), /Current design, unchanged | d+ walls/);
    assert.equal(await design(), authored, "the authored design is byte-identical while a proposal is only being reviewed");
    await preview.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await shot(page, vp.name, "01-proposal-previewed-design-unchanged.png", "the AI layout proposal is previewed with its assumptions and Apply/Discard; the authored design is byte-identical", null);

    // Discard leaves the authored design exactly as it was.
    await page.getByRole("button", { name: "Discard" }).click();
    await idle(page, 600);
    assert.match(clean(await page.locator(".arch-ai").innerText()), /Your proposal appears here/);
    assert.equal(await design(), authored, "after Discard the design is byte-identical");

    // Apply replaces only the selected level, as a normal undoable change.
    await page.getByRole("button", { name: "Generate AI proposal" }).click();
    await preview.waitFor({ timeout: 30000 });
    await idle(page, 600);
    assert.equal(await design(), authored, "still unchanged before Apply");
    await page.getByRole("button", { name: "Apply reviewed proposal to this level" }).click();
    await idle(page, 2500);
    const applied = await stats();
    assert.equal(applied.walls, LAYOUT.walls.length, "the level now holds exactly the proposed walls: " + JSON.stringify(applied));
    assert.ok(applied.revision > authoredStats.revision, "the apply is a new design revision");
    assert.notEqual(await design(), authored);
    evidence.reviews.push({ viewport: vp.name, authored: authoredStats, afterApply: applied, requests: requests.length });
    await page.getByRole("button", { name: "Drawing studio", exact: true }).click();
    await idle(page, 1200);
    await shot(page, vp.name, "02-after-apply-the-level-holds-the-proposal.png", "after Apply the level holds exactly the proposed walls; before Apply nothing had changed", null);
    // Undo returns the authored walls (the apply went through the normal history).
    await page.getByRole("button", { name: "Undo", exact: false }).first().click();
    await idle(page, 2000);
    const undone = await stats();
    assert.equal(undone.walls, authoredStats.walls, "undo restores the authored walls: " + JSON.stringify(undone));

    assert.deepEqual(expectedResponses, [{ status: 404, path: "/api/auth/get-session" }], "only the unauthenticated local session endpoint may return 404");
    evidence.expectedEnvironmentResponses.push({ viewport: vp.name, responses: expectedResponses });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, aiRequests: requests.length, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] preview shown with assumptions; design byte-identical through review and Discard; Apply replaces the level (" + authoredStats.walls + " -> " + applied.walls + " walls); undo restores; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("X-07 PASS: an AI layout proposal is previewed apart from the authored design, which stays byte-identical until Apply, at both viewports; 4 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /x07-layout-proposal-review\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
