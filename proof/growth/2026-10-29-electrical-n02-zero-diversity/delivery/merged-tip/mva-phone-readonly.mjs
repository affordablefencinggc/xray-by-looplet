import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const repo = process.cwd();
const output = process.argv[2];
const url = process.argv[3] ?? "http://127.0.0.1:8113/";
if (!output) throw new Error("Pass an output directory.");
const mvaPath = "C:/Users/danie/.codex/skills/multi-view-audit/inject.js";
const mva = readFileSync(mvaPath, "utf8");
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
const result = {
  row: "N-02",
  audit: "look-only desktop with phone frame",
  sourceBranch: git("branch", "--show-current"),
  sourceCommit: git("rev-parse", "HEAD"),
  viewport: { width: 1280, height: 800 },
  deviceFrame: "phone",
  url,
  mvaInjectionSha256: sha256(mva),
  consoleErrors: [],
  pageErrors: [],
  httpErrors: [],
};
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: result.viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("console", (message) => { if (message.type() === "error") result.consoleErrors.push(message.text()); });
  page.on("pageerror", (error) => result.pageErrors.push(error.message));
  page.on("response", (response) => { if (response.status() >= 400) result.httpErrors.push({ status: response.status(), url: response.url() }); });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
  await page.evaluate((source) => { (0, eval)(source); }, mva);
  await page.evaluate(() => window.__mva.phone());
  await page.waitForFunction(() => {
    const frame = document.querySelector("#__multi_view_audit iframe");
    const doc = frame?.contentDocument;
    return !!doc && doc.readyState === "complete" && !!doc.body
      && (doc.querySelector('[data-hydration-status="ready"]') || doc.body.innerText.includes("Read-Only Mode"));
  }, undefined, { timeout: 60000 });
  const frame = page.locator("#__multi_view_audit iframe");
  result.phoneFrame = await frame.evaluate((element) => {
    const doc = element.contentDocument;
    const text = doc?.body?.innerText ?? "";
    return {
      loaded: !!doc && doc.readyState === "complete",
      readOnlyGuardVisible: text.includes("Read-Only Mode"),
      text: text.replace(/\s+/g, " ").trim().slice(0, 240),
      viewportWidth: element.contentWindow?.innerWidth ?? null,
      viewportHeight: element.contentWindow?.innerHeight ?? null,
    };
  });
  assert.equal(result.phoneFrame.loaded, true);
  const imagePath = `${output}/desktop-1280x800-with-phone-frame.png`;
  mkdirSync(output, { recursive: true });
  const imageBytes = await page.screenshot({ path: imagePath, fullPage: false, animations: "disabled" });
  result.capture = { path: imagePath.replaceAll("\\", "/"), sha256: sha256(imageBytes), bytes: imageBytes.byteLength, width: imageBytes.readUInt32BE(16), height: imageBytes.readUInt32BE(20) };
  result.mvaReadOnly = true;
  assert.deepEqual(result.consoleErrors, []);
  assert.deepEqual(result.pageErrors, []);
  assert.deepEqual(result.httpErrors, []);
  result.verdict = "PASS";
  writeFileSync(`${output}/results.json`, `${JSON.stringify(result, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  await context.close();
} finally {
  await browser.close();
}
