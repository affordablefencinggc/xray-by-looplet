import assert from "node:assert/strict";
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const resultPath = resolve(here, "coverage-page-browser-results.json");
const evidence = { assertions: [], consoleErrors: [], pageErrors: [] };
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.on("console", (message) => { if (message.type() === "error") evidence.consoleErrors.push(message.text()); });
page.on("pageerror", (error) => evidence.pageErrors.push(error.message));

function check(condition, label, details) {
  assert.ok(condition, label);
  evidence.assertions.push({ label, passed: true, ...(details === undefined ? {} : { details }) });
}

try {
  const response = await page.goto("http://127.0.0.1:8080/industry-coverage/index.html", { waitUntil: "domcontentloaded" });
  check(response?.status() === 200, "A–Z report loads from the running app", response?.status());
  check(await page.locator(".requirement").count() === 375, "A–Z shows all 375 requirements");
  const t09 = page.locator("#requirement-T-09");
  check(await t09.getAttribute("data-state") === "verified" && await t09.getAttribute("data-checked") === "true", "T-09 is visibly verified and checked");
  check((await page.locator(".status-guide").innerText()).includes("Only 9 rows currently have their full acceptance check recorded."), "Summary reflects nine evidence-complete rows");
  await page.screenshot({ path: resolve(here, "coverage-summary-desktop.png") });

  await page.locator("#status").selectOption("verified");
  const verifiedRows = page.locator(".requirement:not(.hidden)");
  check(await verifiedRows.count() === 9, "Verified filter shows exactly nine requirements");
  check(await page.locator("#requirement-T-09").isVisible(), "Verified filter includes T-09");

  await page.locator("#status").selectOption("gap");
  check(await page.locator(".requirement:not(.hidden)").count() === 234, "Gap filter shows 234 open capability gaps");
  await page.locator("#status").selectOption("");
  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  check(mobile.document <= mobile.viewport, "A–Z report has no document-level horizontal overflow at 390px", mobile);
  await page.screenshot({ path: resolve(here, "coverage-summary-mobile.png") });
  check(evidence.consoleErrors.length === 0, "No browser console errors", evidence.consoleErrors);
  check(evidence.pageErrors.length === 0, "No uncaught browser errors", evidence.pageErrors);
  evidence.result = "PASS";
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = error instanceof Error ? error.stack ?? error.message : String(error);
} finally {
  await page.close().catch(() => {});
  await browser.close().catch(() => {});
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2));
}
console.log(JSON.stringify(evidence, null, 2));
if (evidence.result !== "PASS") process.exitCode = 1;
