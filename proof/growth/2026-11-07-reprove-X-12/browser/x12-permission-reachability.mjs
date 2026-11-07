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
const resultPath = join(browserDir, "x12-permission-reachability.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-x12-permission-reachability/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.x12.permission-reachability/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/assistant/PermissionControls.tsx",
  "src/studio/assistant/permissionControls.css",
  "src/studio/assistant/permissions.ts",
  "src/studio/LiveAssistant.tsx",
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

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic X source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const DENIED = "The user declined this action. Nothing was changed; ask before retrying.";

// Every button of a pending prompt must be fully inside the viewport and be what a real pointer would hit at its centre.
async function reachability(page, vp, label) {
  const card = page.locator('.assistant-permission-card[role="alertdialog"]').first();
  await card.waitFor({ timeout: 20000 });
  await page.waitForTimeout(350);
  const report = await page.evaluate(() => {
    const out = [];
    for (const name of ["Allow once", "Allow for this chat", "Deny"]) {
      const el = document.querySelector('.assistant-permission-card button[aria-label="' + name + '"]');
      if (!el) { out.push({ name, present: false }); continue; }
      const r = el.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      out.push({ name, present: true, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        inside: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hitSelf: hit === el || el.contains(hit) });
    }
    return { vw: innerWidth, vh: innerHeight, buttons: out };
  });
  for (const button of report.buttons) {
    assert.equal(button.present, true, label + ": " + button.name + " exists");
    assert.equal(button.inside, true, label + ": " + button.name + " is fully inside the viewport " + JSON.stringify(report));
    assert.equal(button.hitSelf, true, label + ": a pointer at the centre of " + button.name + " hits the button " + JSON.stringify(report));
  }
  evidence.reachability.push({ viewport: vp.name, label, report });
  return report;
}

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.reachability = [];
  evidence.keyboard = [];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    let drawAt = 0;
    const { turns } = await installProvider(page, {
      decide: ({ last, jobId }) => {
        if (!last) return call("read_workflow_route", { expectedJobId: jobId, workflow: "architecture" });
        if (last.name === "navigate_workspace" && !last.isError) return call("read_architect_design", { expectedJobId: jobId });
        if (last.name === "read_architect_design" && !last.isError) {
          drawAt += 1000;
          return call("draw_architect_elements", { expectedJobId: jobId, expectedRevision: last.json.project.revision,
            operations: [{ kind: "wall", levelId: last.json.project.levels[0].id, a: [0, drawAt], b: [4000, drawAt], ref: "w" + drawAt }] });
        }
        if (last.name === "draw_architect_elements") return [{ text: last.isError ? "The wall was not drawn: " + last.text.slice(0, 80) : "The wall was drawn." }];
        return null;
      },
    });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    await page.waitForTimeout(2500);
    await openSyntheticDrawing(page, "Synthetic-X-Source.svg", SVG);
    await page.getByRole("button", { name: "Design", exact: true }).click();
    await page.waitForTimeout(2500);
    await openAssistant(page);
    assert.equal(await page.locator('select[aria-label="Assistant permissions"]').inputValue(), "ask", "the default permission mode asks before edits");
    const wallCount = async () => { const raw = await storedDesign(page, jobId); return raw ? JSON.parse(raw).walls.length : 0; };
    const lastDrawResult = () => { for (const t of [...turns].reverse()) { const p = t.contents.at(-1).parts.find(x => x.functionResponse?.name === "draw_architect_elements"); if (p) return p.functionResponse.response.text; } return null; };
    const designBefore = await storedDesign(page, jobId);

    // 1. Docked rail: the first prompt (move the workspace). Then the panel flips to its small floating state for the draw prompt.
    await send(page, "Draw a wall on the first line");
    await reachability(page, vp, "first prompt");
    await shot(page, vp.name, "01-first-prompt-reachable.png", "the first permission prompt with Allow once, Allow for this chat and Deny all inside the viewport", null);
    await page.locator('.assistant-permission-card button[aria-label="Allow for this chat"]').click();
    await reachability(page, vp, "draw prompt after the panel changes state");
    await shot(page, vp.name, "02-draw-prompt-reachable.png", "the draw prompt after navigating to Sketch (the small floating panel state) with all three buttons inside the viewport", null);
    const panel = await page.evaluate(() => { const b = document.querySelector(".live-assistant-panel").getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; });
    evidence.reachability.push({ viewport: vp.name, label: "panel rect at the draw prompt", panel });
    // Deny with a real pointer click: nothing changes.
    await page.locator('.assistant-permission-card button[aria-label="Deny"]').click();
    await page.waitForFunction(() => !document.querySelector(".assistant-permission-card"), null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    assert.equal(lastDrawResult().includes(DENIED), true, "the model is told the user declined");
    assert.equal(await storedDesign(page, jobId), designBefore, "Deny leaves the authoritative design byte-identical");
    assert.equal(await wallCount(), 0);

    // 2. Keyboard: focus lands inside the prompt, Tab reaches every button including Deny, Escape denies.
    await send(page, "Draw a wall on the second line");
    await reachability(page, vp, "keyboard prompt");
    const focusName = () => page.evaluate(() => { const a = document.activeElement; return a && a.closest(".assistant-permission-card") ? a.getAttribute("aria-label") : "OUTSIDE:" + (a?.tagName ?? "none"); });
    const first = await focusName();
    assert.equal(first, "Deny", "focus starts on the safest button inside the prompt");
    const visited = new Set([first]);
    for (let i = 0; i < 4; i++) { await page.keyboard.press("Tab"); visited.add(await focusName()); }
    for (const name of ["Allow once", "Allow for this chat", "Deny"]) assert.ok(visited.has(name), "Tab reaches " + name + ": " + [...visited].join(" | "));
    evidence.keyboard.push({ viewport: vp.name, focusStartsOn: first, tabVisited: [...visited] });
    await page.locator('.assistant-permission-card button[aria-label="Deny"]').focus();
    await shot(page, vp.name, "03-keyboard-focus-in-prompt.png", "keyboard focus on Deny inside the prompt", null);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".assistant-permission-card"), null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    assert.equal(lastDrawResult().includes(DENIED), true, "Escape declines");
    assert.equal(await storedDesign(page, jobId), designBefore, "Escape leaves the design byte-identical");
    assert.equal(await page.locator("textarea").count() > 0, true, "the panel is still open after Escape on a prompt");

    // 3. Collapsing the panel while a prompt is pending declines it instead of leaving it unanswerable.
    await send(page, "Draw a wall on the third line");
    await reachability(page, vp, "collapse prompt");
    await page.getByRole("button", { name: "Collapse live assistant" }).click();
    await page.waitForFunction(() => !document.querySelector(".assistant-permission-card"), null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    assert.equal(lastDrawResult().includes(DENIED) || lastDrawResult().includes("Stopped"), true, "collapsing declines the pending prompt");
    assert.equal(await storedDesign(page, jobId), designBefore, "collapsing leaves the design byte-identical");
    await openAssistant(page);

    // 4. The allow path still works: Allow once draws the wall.
    await send(page, "Draw a wall on the fourth line");
    await reachability(page, vp, "allow prompt");
    await page.locator('.assistant-permission-card button[aria-label="Allow once"]').click();
    await page.waitForFunction(() => !document.querySelector(".assistant-permission-card"), null, { timeout: 20000 });
    await page.waitForTimeout(2000);
    assert.equal(await wallCount(), 1, "Allow once draws exactly one wall: " + String(lastDrawResult()).slice(0, 400));

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, providerTurns: turns.length, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] 5 prompts: every button inside the viewport and hit by a pointer; Deny, Escape and collapse leave the design byte-identical; Allow once draws 1 wall; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("X-12 permission reachability PASS at both viewports; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /x12-permission-reachability\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
