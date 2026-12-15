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
const resultPath = join(browserDir, "x13-automation-provenance.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-x13-automation-provenance/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.x13.automation-provenance/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/assistant/provenance.ts",
  "src/studio/assistant/provenance.test.ts",
  "src/studio/assistant/workPacket.ts",
  "src/studio/assistant/workPacketRuntime.ts",
  "src/studio/assistant/WorkPacketPanel.tsx",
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
const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");
// The same chain rule the app uses, written independently here: the hash of the event without its own hash field.
const eventHash = (event) => { const { hash, ...rest } = event; return sha256(JSON.stringify({ id: rest.id, packetId: rest.packetId, projectId: rest.projectId, sequence: rest.sequence, at: rest.at, kind: rest.kind, payload: rest.payload, previousHash: rest.previousHash })); };
function verifyChain(packet, events) {
  if (events.length !== packet.sequence) return "event count " + events.length + " differs from packet sequence " + packet.sequence;
  let previous = null;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.sequence !== i + 1 || e.previousHash !== previous || eventHash(e) !== e.hash) return "event " + (i + 1) + " (" + e.kind + ") breaks the chain";
    previous = e.hash;
  }
  return previous === packet.auditHead ? null : "audit head differs";
}

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.records = [];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    let drawn = false;
    const { turns } = await installProvider(page, {
      decide: ({ last, jobId }) => {
        if (!last) return drawn ? [{ text: "The wall was drawn." }] : call("read_workflow_route", { expectedJobId: jobId, workflow: "architecture" });
        if (last.name === "read_workflow_route" && !last.isError) return drawn ? [{ text: "The wall was drawn." }] : call("read_project_context", {});
        if (last.name === "read_project_context" && !last.isError) return drawn ? [{ text: "The wall was drawn." }] : call("navigate_workspace", { expectedJobId: jobId, pane: "sketch" });
        if (last.name === "navigate_workspace" && !last.isError) return call("read_architect_design", { expectedJobId: jobId });
        if (last.name === "read_architect_design" && !last.isError) {
          if (drawn) return [{ text: "The wall was drawn." }];
          return call("draw_architect_elements", { expectedJobId: jobId, expectedRevision: last.json.project.revision,
            operations: [{ kind: "wall", levelId: last.json.project.levels[0].id, a: [0, 1000], b: [4000, 1000], ref: "provenance-wall" }] });
        }
        if (last.name === "draw_architect_elements") { drawn = true; return [{ text: last.isError ? "The wall was not drawn." : "The wall was drawn." }]; }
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

    await send(page, "Draw one wall on the first line");
    const prompts = await answerPrompts(page, (title) => /Draw design elements/.test(title) ? "Allow once" : "Allow for this chat");
    assert.deepEqual(prompts.map(p => p.choice), ["Allow for this chat", "Allow once"], "navigate was allowed for the chat, the draw once: " + JSON.stringify(prompts));
    await page.waitForTimeout(1500);
    const stored = JSON.parse(await storedDesign(page, jobId));
    assert.equal(stored.walls.length, 1, "the accepted change is in the saved design");

    // The task record is visible to the person: the instructions in force are named on it.
    await page.locator("details.assistant-work-packet > summary").click();
    await page.waitForTimeout(500);
    const line = page.locator("[data-instructions-sha256]");
    await line.waitFor();
    const shown = await line.getAttribute("data-instructions-sha256");
    const lineText = clean(await line.innerText());
    assert.match(lineText, /Instructions in force: operating manual [0-9a-f]{12} \| xray\.internal-draft\/1 \| xray\.workflow\/1 \| minimax/);
    // Bring the line into view the way a person would: scrolling every scrolling parent (the task-record box and, now that it can shrink, the shell around it).
    for (let attempt = 0; attempt < 3; attempt++) { await page.waitForTimeout(400); await line.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); }
    await page.waitForTimeout(400);
    assert.equal(await line.evaluate((el) => { const r = el.getBoundingClientRect(); let p = el.parentElement; while (p && p !== document.body) { const b = p.getBoundingClientRect(); if (getComputedStyle(p).overflowY !== "visible" && (r.top < b.top - 1 || r.bottom > b.bottom + 1)) return false; p = p.parentElement; } return r.top >= 0 && r.bottom <= innerHeight; }), true, "the instructions line is fully visible inside its scrolling parents");
    await shot(page, vp.name, "01-instructions-in-force-on-the-task-record.png", "the task record names the operating manual hash, policy, workflow contract and provider in force", null);

    // Export the record with a real click and read what it contains.
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
    const exportPath = join(packageDir, "tests", "task-record-" + vp.name + ".json");
    mkdirSync(dirname(exportPath), { recursive: true });
    await download.saveAs(exportPath);
    const record = JSON.parse(readFileSync(exportPath, "utf8"));
    const { packet, events } = record;
    const manual = await page.evaluate(async () => (await import("/src/studio/assistant/skills.ts")).ASSISTANT_OPERATING_MANUAL);
    const expected = sha256(manual);
    assert.equal(packet.provenance.manualSha256, expected, "the recorded hash is the hash of the exact manual text the app serves");
    assert.equal(shown, expected);
    assert.equal(packet.provenance.manualBytes, Buffer.byteLength(manual, "utf8"));
    const intake = events.find(e => e.kind === "intake");
    assert.equal(intake.payload.instructions.manualSha256, expected);
    const intents = events.filter(e => e.kind === "tool-intent"), results = events.filter(e => e.kind === "tool-result");
    assert.ok(intents.length >= 3 && results.length >= 3, "the journal holds the tool calls: " + events.map(e => e.kind).join(","));
    for (const e of [...intents, ...results]) assert.equal(e.payload.instructions, expected, e.kind + " " + e.payload.tool + " names the instructions in force");
    const draw = results.find(e => e.payload.tool === "draw_architect_elements");
    assert.ok(draw, "the accepted draw is in the journal");
    assert.match(JSON.stringify(draw.payload.result), /revision/i, "the receipt names the design revision it produced");
    const drawIntent = intents.find(e => e.payload.tool === "draw_architect_elements");
    assert.deepEqual(drawIntent.payload.args.operations[0].a, [0, 1000], "the intent records exactly what was proposed");
    assert.deepEqual(stored.walls[0].a, [0, 1000], "and the saved design holds exactly that");
    assert.ok(events.some(e => e.kind === "model-response-unreviewed" && /MiniMax-M2/.test(JSON.stringify(e.payload))), "the model that answered is recorded");
    assert.ok(events.indexOf(drawIntent) < events.indexOf(draw), "intent precedes result");
    assert.equal(verifyChain(packet, events), null, "the journal's hash chain verifies independently");
    // Editing any recorded instruction hash breaks the chain: the record cannot be silently rewritten afterwards.
    const tampered = JSON.parse(JSON.stringify(events));
    tampered.find(e => e.kind === "tool-result" && e.payload.tool === "draw_architect_elements").payload.instructions = "0".repeat(64);
    assert.match(verifyChain(packet, tampered), /breaks the chain/);
    evidence.records.push({ viewport: vp.name, manualSha256: expected, manualBytes: packet.provenance.manualBytes, events: events.length, toolIntents: intents.length, toolResults: results.length, file: "tests/task-record-" + vp.name + ".json", exportSha256: sha256(readFileSync(exportPath, "utf8")) });
    await shot(page, vp.name, "02-after-export.png", "the task record after export: the accepted wall, the instructions in force and the saved event count", null);

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, providerTurns: turns.length, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] manual " + expected.slice(0, 12) + " recorded on the task, the intake, " + intents.length + " tool intents and " + results.length + " tool results; chain verifies; tamper detected; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("X-13 PASS: the instructions in force are recorded with the task and every tool intent and result, and the exported journal verifies, at both viewports; 4 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /x13-automation-provenance\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
