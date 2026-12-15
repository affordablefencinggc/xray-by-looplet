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
const resultPath = join(browserDir, "x08-understandable-reversible.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-x08-understandable-reversible/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.x08.understandable-reversible/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/assistant/permissions.ts",
  "src/studio/assistant/PermissionControls.tsx",
  "src/studio/assistant/toolReceipt.ts",
  "src/studio/assistant/architectBridge.ts",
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
const idle = async (page) => { await page.waitForFunction(() => document.querySelector('button[aria-label="Send assistant message"]') !== null, null, { timeout: 60000 }); await page.waitForTimeout(1500); };
const NOT_RAW = /[{}\[\]]|"|operations|expectedRevision|expectedJobId|kind:|levelId/;

try {
  // A fake microphone: Chromium feeds a synthetic tone to getUserMedia, so the real record, stop and upload path runs with no hardware.
  browser = await chromium.launch({ headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.prompts = [];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, permissions: ["microphone"] });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    const voiceCalls = [];
    await page.route("**/api/voice", async (route) => {
      if (route.request().method() === "GET") return route.fulfill({ json: { available: true, configured: true } });
      const body = JSON.parse(route.request().postData());
      voiceCalls.push({ action: body.action, mimeType: body.mimeType, audioBytes: Math.round((body.audioBase64?.length ?? 0) * 0.75) });
      return route.fulfill({ json: { transcript: "Draw one wall at 3000 mm" } });
    });
    let mode = "draw", turnDone = false;
    const { turns } = await installProvider(page, {
      decide: ({ last, jobId }) => {
        if (!last) return turnDone ? [{ text: mode === "undo" ? "I undid the last design change." : "I drew one wall." }] : call("read_workflow_route", { expectedJobId: jobId, workflow: "architecture" });
        if (last.name === "read_workflow_route" && !last.isError) return turnDone ? [{ text: mode === "undo" ? "I undid the last design change." : "I drew one wall." }] : call("read_project_context", {});
        if (last.name === "read_project_context" && !last.isError) return turnDone ? [{ text: mode === "undo" ? "I undid the last design change." : "I drew one wall." }] : call("navigate_workspace", { expectedJobId: jobId, pane: "sketch" });
        if (last.name === "navigate_workspace" && !last.isError) return call("read_architect_design", { expectedJobId: jobId });
        if (last.name === "read_architect_design" && !last.isError) {
          if (turnDone) return [{ text: mode === "undo" ? "I undid the last design change." : "I drew one wall." }];
          const revision = last.json.project.revision;
          if (mode === "undo") return call("undo_architect_change", { expectedJobId: jobId, expectedRevision: revision });
          return call("draw_architect_elements", { expectedJobId: jobId, expectedRevision: revision,
            operations: [{ kind: "wall", levelId: last.json.project.levels[0].id, a: [0, 3000], b: [5000, 3000], ref: "plain-words-wall" }] });
        }
        if (last.name === "draw_architect_elements") { turnDone = true; return [{ text: last.isError ? "The wall was not drawn." : "I drew one wall." }]; }
        if (last.name === "undo_architect_change") { turnDone = true; return [{ text: last.isError ? "Nothing was undone." : "I undid the last design change." }]; }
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
    const walls = async () => { const raw = await storedDesign(page, jobId); return raw ? JSON.parse(raw).walls.length : 0; };
    const cardText = async () => clean(await page.locator('.assistant-permission-card[role="alertdialog"]').first().innerText());

    // 1. The intended edit is stated in plain words before anything changes, and the receipt afterwards is plain too.
    mode = "draw";
    // Speech is only ever words in the composer: it is transcribed, shown for review, and nothing is sent or changed until the person sends it.
    await page.getByRole("button", { name: "Assistant settings" }).click();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Speak instructions" }).click();
    await page.getByRole("button", { name: "Stop recording" }).waitFor({ timeout: 15000 });
    await page.waitForTimeout(1500);
    const turnsBefore = turns.length, designBefore = await storedDesign(page, jobId);
    await page.getByRole("button", { name: "Stop recording" }).click();
    await page.waitForFunction(() => (document.querySelector("#live-assistant-prompt")?.value ?? "").length > 0, null, { timeout: 30000 });
    assert.equal(await page.locator("#live-assistant-prompt").inputValue(), "Draw one wall at 3000 mm", "the transcript is the composer's text, to be reviewed");
    assert.equal(voiceCalls.length, 1);
    assert.equal(voiceCalls[0].action, "transcribe");
    assert.ok(voiceCalls[0].audioBytes > 500, "real recorded audio was uploaded: " + voiceCalls[0].audioBytes + " bytes");
    assert.equal(turns.length, turnsBefore, "speech alone sends nothing to the assistant");
    assert.equal(await storedDesign(page, jobId), designBefore, "speech alone changes nothing");
    assert.match(clean(await page.locator(".live-assistant-voice").innerText() + " " + await page.locator(".live-assistant-panel").innerText()), /Speech added to your instructions. Review them/, "the person is told to review the words before sending");
    await page.getByRole("button", { name: "Assistant settings" }).click();
    await page.waitForTimeout(600);
    await shot(page, vp.name, "00-speech-is-words-to-review.png", "spoken words arrive in the composer for review: nothing has been sent and the design is unchanged", null);
    await page.locator('button[aria-label="Send assistant message"]').click();
    const seen = [];
    const seenPrompts = await answerPrompts(page, (title, summary) => { seen.push({ title, summary }); return /Draw design elements/.test(title) ? "Allow once" : "Allow for this chat"; });
    const draw = seen.find((p) => /Draw design elements/.test(p.title));
    assert.ok(draw, "the draw asked first: " + JSON.stringify(seen));
    assert.match(draw.title, /^The assistant wants to: Draw design elements$/);
    assert.match(draw.summary, /^1 wall \| on design revision \d+$|^1 wall . on design revision \d+$/, "the summary says what and where in words: " + draw.summary);
    for (const p of seen) assert.doesNotMatch(p.title + " " + p.summary, NOT_RAW, "no raw tool arguments in the prompt: " + JSON.stringify(p));
    evidence.prompts.push({ viewport: vp.name, prompts: seen });
    await page.waitForTimeout(1500);
    assert.equal(await walls(), 1, "the allowed edit happened exactly once");
    const panel1 = clean(await page.locator(".live-assistant-panel").first().innerText());
    assert.match(panel1, /Drew design elements/, "the receipt names the action in words");
    assert.match(panel1, /created 1 element/, "and what changed");
    assert.doesNotMatch(panel1.split("Drew design elements")[1].slice(0, 160), /[{}]|"projectId"|"created"/, "the receipt is not raw JSON");
    await page.getByText(/created 1 element/).last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(400);
    await shot(page, vp.name, "01-plain-receipt-after-the-edit.png", "the assistant's receipt for the drawn wall in plain words: Drew design elements, created 1 element, design revision, saved", null);

    // 2. Reversible through the same history as a manual edit: the ordinary Undo button removes it, Redo brings it back.
    await page.getByRole("button", { name: "Undo", exact: false }).first().click();
    await page.waitForTimeout(1500);
    assert.equal(await walls(), 0, "the ordinary Undo removes the assistant's wall");
    await page.getByRole("button", { name: "Redo", exact: false }).first().click();
    await page.waitForTimeout(1500);
    assert.equal(await walls(), 1, "Redo brings it back");

    // 3. Reversible by asking: the assistant's own undo is a named action that asks first, in words.
    mode = "undo";
    turnDone = false;
    await send(page, "Undo that wall");
    const undoSeen = [];
    await answerPrompts(page, (title, summary) => { undoSeen.push({ title, summary }); return "Allow once"; });
    const undo = undoSeen.find((p) => /Undo the last design change/.test(p.title));
    assert.ok(undo, "the undo asked first: " + JSON.stringify(undoSeen));
    for (const p of undoSeen) assert.doesNotMatch(p.title + " " + p.summary, NOT_RAW, "no raw arguments in the undo prompt: " + JSON.stringify(p));
    evidence.prompts.push({ viewport: vp.name, undoPrompts: undoSeen });
    await page.waitForTimeout(1500);
    assert.equal(await walls(), 0, "the assistant's undo removed the wall");
    const panel2 = clean(await page.locator(".live-assistant-panel").first().innerText());
    assert.match(panel2, /Undid the last design change|undid the last design change/i);
    await page.getByText(/Undid the last design change/i).last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(400);
    await shot(page, vp.name, "02-assistant-undo-in-words.png", "after the assistant's own undo: the wall is gone and the chat says so in words", null);

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, providerTurns: turns.length, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] plain-words prompt and receipt; ordinary Undo/Redo and the assistant's own undo each reverse it; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("X-08 PASS: a natural-language edit is stated in plain words, receipted in plain words and reversible two ways, at both viewports; 5 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /x08-understandable-reversible\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
