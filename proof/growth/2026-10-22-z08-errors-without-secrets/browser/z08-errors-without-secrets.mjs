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
const resultPath = join(browserDir, "z08-errors-without-secrets.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-z08-errors-without-secrets/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.z08.errors-without-secrets/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/lib/credentialShapes.ts",
  "src/lib/credentialShapes.test.ts",
  "src/studio/assistant/transport.ts",
  "src/studio/architect/layoutTransport.ts",
  "src/studio/materialAiTransport.ts"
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

// Hostile provider: every error body echoes a prompt sentinel and credential-shaped strings, the way a misbehaving upstream or proxy could.
const KEY = "sk-SYNTHETICKEY0123456789abcdefABCDEF";
const BEARER = "SYNTHETICBEARERTOKEN123456789";
const PROMPT = "PRIVATE-PROMPT-SENTINEL-7f3a9";
const ECHO = "upstream failure for prompt " + PROMPT + " using Authorization: Bearer " + BEARER + " and key " + KEY + " api_key=SYNTHETICAPIKEYVALUE12345";
const CREDENTIALS = [KEY, BEARER, "SYNTHETICAPIKEYVALUE12345", "SYNTHETICKEY0123456789"];
const leaks = (text) => CREDENTIALS.filter((c) => text.includes(c));

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [], consoleLines = [], requests = [];
    page.on("pageerror", (e) => { errors.push(e.message); consoleLines.push("pageerror: " + e.message); });
    page.on("console", (m) => { consoleLines.push(m.type() + ": " + m.text()); if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    page.on("request", (r) => requests.push({ method: r.method(), url: r.url(), body: r.postData() ?? "" }));
    const found = {};
    await installProvider(page, { onRequest: async ({ route }) => { await route.fulfill({ status: 500, json: { error: ECHO } }); return true; } });
    await page.route("**/api/material-ai", (route) => route.fulfill({ json: { provider: "Gemini", model: "gemini-test-fixture", configured: true, available: true, message: "Deterministic test fixture" } }));
    await page.route("**/api/architect-ai", (route) => route.fulfill({ status: 502, json: { error: ECHO } }));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);

    // 1. The assistant: the provider fails with a body full of credentials.
    await openAssistant(page);
    await send(page, "Please check this plan " + PROMPT);
    await page.waitForFunction(() => /upstream failure|Assistant request failed|redacted/.test(document.querySelector(".live-assistant")?.innerText ?? ""), null, { timeout: 15_000 });
    await page.waitForTimeout(800);
    const panel = await page.locator(".live-assistant").innerText();
    assert.deepEqual(leaks(panel), [], "the assistant panel shows no credential");
    assert.match(panel, /\[redacted\]/, "the credential was replaced, so the person can see something was removed");
    assert.match(panel, /upstream failure/, "the rest of the message is still shown");
    await shot(page, vp.name, "01-assistant-error-redacted.png", "the assistant error with the credential-shaped strings replaced by [redacted]");
    found["assistant error"] = "credential shapes replaced by [redacted]; rest of the message kept";

    // 2. AI layout: the same echo from the layout service.
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "AI layout", exact: true }).click();
    await page.waitForTimeout(1500);
    await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => /Generate AI proposal/.test(x.textContent || "")); return b && !b.disabled; }, null, { timeout: 30_000 });
    await page.getByRole("button", { name: "Generate AI proposal" }).click();
    await page.locator('.arch-error[role="alert"]').waitFor({ timeout: 15_000 });
    const layoutError = await page.locator('.arch-error[role="alert"]').innerText();
    assert.deepEqual(leaks(layoutError), [], "the AI layout error shows no credential");
    assert.match(layoutError, /\[redacted\]/);
    found["AI layout error"] = "credential shapes replaced by [redacted]";

    // 3. Everything the page keeps or sends: screen, storage, console, address, title, window name, and requests.
    const everything = await page.evaluate(() => JSON.stringify({ text: document.body.innerText, title: document.title, url: location.href, name: window.name, storage: Object.entries(localStorage), session: Object.entries(sessionStorage) }));
    assert.deepEqual(leaks(everything), [], "no credential on screen, in storage, in the title, the address or window.name");
    assert.deepEqual(leaks(consoleLines.join("\n")), [], "no credential in the console");
    assert.deepEqual(leaks(requests.map((r) => r.url + " " + r.body).join("\n")), [], "no request carries a credential");
    const offOrigin = requests.filter((r) => !r.url.startsWith(new URL(baseUrl).origin) && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
    const reporting = offOrigin.filter((r) => r.method !== "GET");
    assert.deepEqual(reporting, [], "nothing is sent to another origin: no error report, beacon or telemetry");
    const sentinelOut = requests.filter((r) => (r.url + " " + r.body).includes(PROMPT) && !/\/api\/minimax-ai/.test(r.url));
    assert.deepEqual(sentinelOut.map((r) => r.url), [], "the prompt text went only to the provider route");
    found["everything kept or sent"] = "no credential on screen, in storage, console, address or any request; " + offOrigin.length + " off-origin GETs (fonts and a development script), 0 non-GET";
    evidence.offOrigin = evidence.offOrigin ?? {};
    evidence.offOrigin[vp.name] = [...new Set(offOrigin.map((r) => new URL(r.url).host))];

    // 4. The exported task record carries no credential either.
    await openAssistant(page);
    const exportButton = page.getByRole("button", { name: "Export task record" });
    await page.locator("details.assistant-work-packet > summary").click();
    await page.waitForTimeout(500);
    if (await exportButton.count()) {
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 10_000 }), exportButton.first().click()]);
      const path = await download.path();
      const exported = readFileSync(path, "utf8");
      assert.deepEqual(leaks(exported), [], "the exported task record carries no credential");
      found["exported task record"] = "no credential in " + exported.length + " bytes";
    } else {
      found["exported task record"] = "no Export task record button on this screen";
    }

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 500));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Z-08 PASS");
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
