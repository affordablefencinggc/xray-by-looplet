import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { installProvider, openAssistant, send } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { createHash as createHash2 } from "node:crypto";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "u08-cancel-and-progress.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u08-cancel-and-progress/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u08.cancel-and-progress/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/ArchitectAi.tsx",
  "src/studio/architect/architectAiCompare.test.ts"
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

const LAYOUT = { name: "Synthetic studio layout", assumptions: ["Egress widths are not checked."],
  walls: [{ a: [0, 0], b: [9000, 0] }, { a: [9000, 0], b: [9000, 6000] }, { a: [9000, 6000], b: [0, 6000] }, { a: [0, 6000], b: [0, 0] }],
  openings: [], rooms: [{ name: "Studio", point: [4500, 3000] }] };
const DELAY = 5000;

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    const found = {};
    let served = 0;
    await page.route("**/api/material-ai", (route) => route.fulfill({ json: { provider: "Gemini", model: "gemini-test-fixture", configured: true, available: true, message: "Deterministic test fixture" } }));
    await page.route("**/api/architect-ai", async (route) => {
      const raw = route.request().postData(), body = JSON.parse(raw);
      await new Promise((resolve) => setTimeout(resolve, DELAY));
      served++;
      const run = { schema: "xray.architect-ai/v1", id: body.requestId, projectId: body.projectId, designRevision: body.designRevision, result: LAYOUT,
        provider: "Gemini (deterministic fixture)", model: "gemini-test-fixture", requestDigest: createHash2("sha256").update(raw).digest("hex") };
      try { await route.fulfill({ json: { run } }); } catch { /* the page aborted the request: that is the point */ }
    });
    const providerState = await installProvider(page, { delayMs: DELAY });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const design = () => page.evaluate(async (id) => { const { architectKey } = await import("/src/studio/architect/persistence.ts"); return localStorage.getItem(architectKey(id)); }, jobId);

    // 1. AI layout: the busy state says so, Cancel stops it, the message is in words, the design is untouched, and the late reply is dropped.
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(1800);
    const authored = await design();
    assert.ok(authored, "a design is authored to protect");
    await page.getByRole("button", { name: "AI layout", exact: true }).click();
    await page.waitForTimeout(1500);
    await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => /Generate AI proposal/.test(x.textContent || "")); return b && !b.disabled; }, null, { timeout: 30000 });
    await page.getByRole("button", { name: "Generate AI proposal" }).click();
    await page.getByRole("button", { name: "Generating and validating..." }).or(page.getByRole("button", { name: /Generating and validating/ })).waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: "Cancel", exact: true }).waitFor({ timeout: 3000 });
    await shot(page, vp.name, "01-ai-layout-working.png", "AI layout: the button says Generating and validating and a Cancel button is shown");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.waitForTimeout(600);
    const alertText = (await page.locator('[role="alert"]').allInnerTexts()).join(" | ");
    assert.match(alertText, /AI layout cancelled\. Your design is unchanged\./, "cancelling says so in words: " + alertText);
    assert.ok(!/aborted/i.test(alertText), "no raw abort message");
    assert.equal(await design(), authored, "the authored design is byte-identical after Cancel");
    await shot(page, vp.name, "02-ai-layout-cancelled.png", "AI layout cancelled: plain message, Generate is available again, design unchanged", ".arch-ai");
    await page.waitForTimeout(DELAY + 1500);
    assert.equal(await page.locator('svg[aria-label="AI layout proposal preview"]').count(), 0, "the late reply is discarded: no proposal appears");
    assert.equal(await design(), authored, "the design is still byte-identical after the late reply");
    assert.equal(served, 1, "the request was served once");
    found["AI layout"] = "busy status + Cancel; cancel message in words; design byte-identical; late reply discarded";

    // 2. Live assistant: Stop ends the turn, says what remains, and a late provider reply never appears.
    await openAssistant(page);
    await send(page, "Say hello after a long wait.");
    await page.locator('button[aria-label="Stop assistant response"]').waitFor({ timeout: 8000 });
    await shot(page, vp.name, "03-assistant-working.png", "Live assistant: the Send button becomes Stop while a reply is pending");
    await page.locator('button[aria-label="Stop assistant response"]').click();
    await page.waitForTimeout(800);
    const panel = await page.locator(".live-assistant").innerText();
    assert.match(panel, /Assistant stopped\. Completed tool actions remain in the project/, "stopping says what remains");
    await page.waitForTimeout(DELAY + 1500);
    const after = await page.locator(".live-assistant").innerText();
    assert.ok(!/Fixture reply/.test(after), "the late provider reply is discarded");
    assert.equal(await page.locator('button[aria-label="Send assistant message"]').count() > 0, true, "Send is available again");
    await shot(page, vp.name, "04-assistant-stopped.png", "Live assistant stopped: the message says completed actions remain; no late reply");
    found["Live assistant"] = "Stop button while pending; stopped message; late reply discarded; Send back";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((m) => vp.name + ": " + clean(m)));
    console.log("[" + vp.name + "] " + Object.keys(found).length + " checks");
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("U-08 PASS");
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
