import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8135/industry-coverage/index.html";
const runs = [
  { name: "desktop-1280x800", viewport: { width: 1280, height: 800 } },
  { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } },
];
const evidence = { result: "RUNNING", target: "Q-01", scope: "headless Chrome search and rendering of the public coverage register row", baseUrl, browser: { channel: "chrome", headless: true }, runs: [], browserErrors: [] };
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  evidence.browser.version = browser.version();
  for (const runSpec of runs) {
    const context = await browser.newContext({ viewport: runSpec.viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on("pageerror", error => evidence.browserErrors.push(`${runSpec.name}: ${error.message}`));
    page.on("console", message => { if (message.type() === "error") evidence.browserErrors.push(`${runSpec.name}: ${message.text()}`); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.locator("#search").fill("Q-01");
    const row = page.locator("#requirement-Q-01");
    await row.waitFor({ state: "visible" });
    await row.scrollIntoViewIfNeeded();
    const state = await row.getAttribute("data-state");
    const checked = await row.getAttribute("data-checked");
    const text = await row.innerText();
    assert.equal(state, "verified", "the rendered coverage record must show its current data state");
    assert.equal(checked, "true", "the rendered coverage record must be checked");
    assert.match(text, /Requirement-to-evidence traceability/);
    assert.match(text, /Each acceptance item points to exact fixture and output/);
    const path = join(packageDir, "runs", runSpec.name, "q01-register-row.png");
    mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path });
    evidence.runs.push({ name: runSpec.name, viewport: runSpec.viewport, state, checked, rowText: text, screenshot: { file: `runs/${runSpec.name}/q01-register-row.png`, bytes: bytes.length, sha256: sha(bytes) } });
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, []);
  evidence.result = "PASS";
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = error instanceof Error ? error.message : String(error);
} finally {
  writeFileSync(join(browserDir, "q01-browser-audit.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
  await browser.close();
}
console.log(JSON.stringify({ result: evidence.result, viewports: evidence.runs.length, browserErrors: evidence.browserErrors.length }, null, 2));