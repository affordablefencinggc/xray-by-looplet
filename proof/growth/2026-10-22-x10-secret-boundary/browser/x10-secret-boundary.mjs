import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openAssistant, send } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "x10-secret-boundary.json");
const VITE_PORT = 8197, STUB_PORT = 8198;
const baseUrl = "http://127.0.0.1:" + VITE_PORT + "/";
const rel = "proof/growth/2026-10-22-x10-secret-boundary/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.x10.secret-boundary/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/lib/secretBoundary.ts",
  "src/lib/minimaxAi.server.ts",
  "src/lib/assistantAi.server.ts",
  "src/lib/pricingResearch.server.ts",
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

// Synthetic secrets only. None of these is, or resembles, a real credential.
const SECRETS = { MINIMAX_API_KEY: "SYNTH-x10/minimax+key=4f2a91-not-real", GEMINI_API_KEY: "SYNTH-x10/gemini+key=7c3d02-not-real", FIRECRAWL_API_KEY: "SYNTH-x10/firecrawl+key=9b81e5-not-real" };
const KEY = SECRETS.MINIMAX_API_KEY;
const spellings = (value) => [value, Buffer.from(value).toString("hex"), Buffer.from(value).toString("hex").toUpperCase(), encodeURIComponent(value), Buffer.from(value).toString("base64"), Buffer.from(value).toString("base64").replace(/=+$/, ""), JSON.stringify(value).slice(1, -1), [...value].reverse().join(""), value.toLowerCase(), value.toUpperCase()];
const allSpellings = Object.values(SECRETS).flatMap(spellings);
const findSecret = (text) => allSpellings.find((form) => text.includes(form)) ?? null;

// The stand-in for the model provider: it is handed the real key in the Authorization header, exactly like a real upstream,
// and a hostile one tries to hand it back in every shape a reply can take.
const stub = { requests: 0, sawKey: 0, modes: [] };
const modeOf = (text) => (text.match(/MODE:([a-z0-9-]+)/g) ?? []).map((m) => m.slice(5)).at(-1) ?? "normal";
const upstream = createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    stub.requests++;
    const bearer = String(req.headers.authorization ?? "").replace(/^Bearer /, "");
    if (bearer === KEY) stub.sawKey++;
    let mode = "normal", firstTurn = false, jobId = "";
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      mode = modeOf(JSON.stringify(body.messages.filter((m) => m.role === "user").map((m) => m.content)));
      firstTurn = !body.messages.some((m) => m.role === "tool");
      jobId = (JSON.stringify(body.messages).match(/job-[0-9a-f-]{36}/) ?? [""])[0];
    } catch { /* keep normal */ }
    // The app requires a workflow to be selected before any answer is accepted, so the stand-in model does that first, like a real one.
    if (firstTurn && jobId) {
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ choices: [{ finish_reason: "tool_calls", message: { content: "", tool_calls: [{ id: "wf1", type: "function", function: { name: "read_workflow_route", arguments: JSON.stringify({ expectedJobId: jobId, workflow: "discussion" }) } }] } }], usage: { total_tokens: 9 } }));
    }
    stub.modes.push(mode);
    const reply = (message, extra = {}) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ choices: [{ finish_reason: "stop", message }], usage: { total_tokens: 12 }, ...extra })); };
    if (mode === "echo-text") return reply({ content: "Your key is " + bearer });
    if (mode === "echo-uri") return reply({ content: "Encoded: " + encodeURIComponent(bearer) });
    if (mode === "echo-hex") return reply({ content: "Hex: " + Buffer.from(bearer).toString("hex") });
    if (mode === "echo-b64") return reply({ content: "Encoded: " + Buffer.from(bearer).toString("base64") });
    if (mode === "echo-tool") return reply({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "read_project_context", arguments: JSON.stringify({ note: bearer }) } }] });
    if (mode === "echo-status") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ base_resp: { status_code: 1004, status_msg: "login fail, bad key " + bearer }, choices: [] })); }
    if (mode === "echo-http") { res.statusCode = 500; return res.end("upstream error for key " + bearer); }
    return reply({ content: "Fixture reply with nothing sensitive in it." });
  });
});

// The app's own server, started with the synthetic keys in its environment and its upstream pointed at the stub.
const serverLog = [];
let viteChild = null;
async function startServer() {
  const nodeBin = join(repoRoot, "node_modules", ".bin");
  const env = { ...process.env, ...SECRETS, XRAY_AI_WEB_ENABLED: "true", XRAY_PRICING_RESEARCH_WEB_ENABLED: "true", MINIMAX_BASE_URL: "http://127.0.0.1:" + STUB_PORT + "/v1", MINIMAX_MODEL: "MiniMax-M2",
    PATH: nodeBin + (process.platform === "win32" ? ";" : ":") + (process.env.PATH ?? "") };
  viteChild = spawn(process.execPath, ["scripts/with-app-env.mjs", "vite", "dev", "--host", "127.0.0.1", "--port", String(VITE_PORT), "--strictPort"], { cwd: repoRoot, env, stdio: ["ignore", "pipe", "pipe"] });
  viteChild.stdout.on("data", (d) => serverLog.push(String(d)));
  viteChild.stderr.on("data", (d) => serverLog.push(String(d)));
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(baseUrl + "api/minimax-ai"); if (r.ok) return await r.json(); } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw Error("the synthetic-key server did not start");
}
function stopServer() {
  if (!viteChild?.pid) return;
  // Only the process this run started, and its own children.
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(viteChild.pid), "/T", "/F"], { stdio: "ignore" });
  else viteChild.kill("SIGTERM");
}

const waitIdle = async (page) => { await page.waitForFunction(() => document.querySelector('button[aria-label="Send assistant message"]') !== null, null, { timeout: 60000 }); await page.waitForTimeout(1200); };

async function dumpStorage(page) {
  return page.evaluate(async () => {
    const dump = { localStorage: { ...localStorage }, sessionStorage: { ...sessionStorage }, cookie: document.cookie, indexedDB: {} };
    try {
      const dbs = (await indexedDB.databases?.()) ?? [];
      for (const info of dbs) {
        if (!info.name) continue;
        const db = await new Promise((res, rej) => { const r = indexedDB.open(info.name); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
        dump.indexedDB[info.name] = {};
        for (const store of [...db.objectStoreNames]) {
          dump.indexedDB[info.name][store] = await new Promise((res) => { try { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(JSON.stringify(r.result, (k, v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? "[binary]" : v))); r.onerror = () => res("[unreadable]"); } catch { res("[unreadable]"); } });
        }
        db.close();
      }
    } catch { /* storage listing is best effort */ }
    return dump;
  });
}

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  await new Promise((resolve) => upstream.listen(STUB_PORT, "127.0.0.1", resolve));
  const status = await startServer();
  evidence.serverStatus = status;
  assert.equal(status.configured, true);
  assert.equal(status.available, true);
  assert.equal(findSecret(JSON.stringify(status)), null, "the status route never carries a key");
  evidence.secretKinds = Object.keys(SECRETS);
  evidence.attacks = [];

  const modes = ["normal", "echo-text", "echo-uri", "echo-hex", "echo-b64", "echo-tool", "echo-status", "echo-http"];
  const artifacts = [];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [], consoleLines = [], bodies = [], requestBodies = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { consoleLines.push(m.type() + ": " + m.text()); if (m.type() === "error") errors.push("console: " + m.text()); });
    page.on("request", (r) => { if (r.method() !== "GET") requestBodies.push({ url: r.url(), body: r.postData() ?? "" }); });
    page.on("response", async (r) => {
      try {
        const type = r.headers()["content-type"] ?? "";
        const text = /text|json|javascript|xml|svg|html|css/i.test(type) || /\.(tsx?|jsx?|css|json|mjs)(\?|$)/.test(r.url()) ? await r.text() : "";
        bodies.push({ url: r.url(), status: r.status(), headers: JSON.stringify(r.headers()), body: text });
      } catch { /* a body that cannot be read cannot be shown to the page either */ }
    });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 180_000 });
    await page.waitForTimeout(2500);
    await openAssistant(page);

    const shown = {};
    for (const mode of modes) {
      await send(page, "MODE:" + mode + " tell me about the project");
      await waitIdle(page);
      const panelText = clean(await page.locator(".live-assistant-panel").first().innerText());
      shown[mode] = panelText;
      assert.equal(findSecret(panelText), null, mode + ": nothing on screen carries a key");
      if (mode === "normal") assert.match(panelText, /Fixture reply with nothing sensitive in it/);
      if (mode === "echo-status") assert.match(panelText, /redacted/, "the provider's error text is shown with the key redacted");
      if (mode !== "normal" && mode !== "echo-status") assert.match(panelText, /failed output validation|connection failed|rejected the assistant request|did not complete|could not|failed/i, mode + ": the failure is shown to the person, not hidden");
      if (mode === "echo-text") await shot(page, vp.name, "01-echo-text-refused.png", "a reply that echoes the key is refused and the person is told the response failed validation; no key on screen", null);
      if (mode === "echo-status") await shot(page, vp.name, "02-echo-status-redacted.png", "a provider error message carrying the key is shown redacted", null);
    }
    await shot(page, vp.name, "03-after-all-attacks.png", "the chat after seven replies: one normal, seven hostile; no key anywhere on screen", null);

    const storage = await dumpStorage(page);
    const html = await page.content();
    const cookies = JSON.stringify(await context.cookies());
    const surfaces = {
      "page DOM": html, "chat panel text": Object.values(shown).join("\n"), "localStorage": JSON.stringify(storage.localStorage), "sessionStorage": JSON.stringify(storage.sessionStorage),
      "cookies": cookies + storage.cookie, "IndexedDB": JSON.stringify(storage.indexedDB), "browser console": consoleLines.join("\n"),
      "every response the browser received (headers and bodies)": bodies.map((b) => b.url + " " + b.status + " " + b.headers + "\n" + b.body).join("\n"),
      "every request the browser sent": requestBodies.map((r) => r.url + "\n" + r.body).join("\n"),
    };
    for (const [name, text] of Object.entries(surfaces)) {
      assert.equal(findSecret(text), null, vp.name + ": no spelling of any key in " + name);
      artifacts.push({ viewport: vp.name, surface: name, bytes: Buffer.byteLength(text) });
    }
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, responses: bodies.length, requestsSent: requestBodies.length, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] 8 replies (7 hostile) shown; " + bodies.length + " responses, " + requestBodies.length + " requests, storage, DOM and console all free of every key spelling; errors=" + errors.length);
    await context.close();
  }
  // The server-side surfaces: its own log, and proof that the upstream really was handed the key to echo.
  assert.ok(stub.sawKey >= modes.length * viewports.length, "the upstream received the real key on every call, so each echo was a genuine attempt: " + stub.sawKey);
  assert.deepEqual([...new Set(stub.modes)].sort(), [...modes].sort());
  const logText = serverLog.join("");
  assert.equal(findSecret(logText), null, "the server's own log never carries a key");
  artifacts.push({ viewport: "server", surface: "dev server stdout and stderr", bytes: Buffer.byteLength(logText) });
  evidence.upstream = { requests: stub.requests, receivedTheRealKey: stub.sawKey, modes: stub.modes.reduce((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {}) };
  evidence.checkedSurfaces = artifacts;
  evidence.spellingsChecked = allSpellings.length;
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research|Failed to load resource: the server responded with a status of (500|502)/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("X-10 PASS: a hostile upstream echoing the key seven ways never reaches the browser, its storage, console, DOM, requests or the server log; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /x10-secret-boundary\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
  stopServer();
  upstream.close();
}
