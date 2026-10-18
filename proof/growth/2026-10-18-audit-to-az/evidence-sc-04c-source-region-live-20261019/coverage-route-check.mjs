import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const output = resolve("proof/growth/2026-10-18-audit-to-az/evidence-sc-04c-source-region-live-20261019");
mkdirSync(output, { recursive: true });
const checkout = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const browser = await chromium.launch({ headless: true, ...(process.platform === "win32" ? { channel: "msedge" } : {}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const browserErrors = [];
page.on("pageerror", error => browserErrors.push(error.message));
page.on("console", message => { if (message.type() === "error") browserErrors.push(message.text()); });
page.on("requestfailed", request => browserErrors.push(`request failed: ${request.url()} (${request.failure()?.errorText ?? "unknown"})`));

try {
  const response = await page.goto("http://127.0.0.1:8080/industry-coverage/index.html", { waitUntil: "domcontentloaded" });
  if (response?.status() !== 200) throw new Error(`A–Z report returned HTTP ${response?.status() ?? "no response"}`);
  await page.waitForSelector("#results");
  const t10 = page.locator("#requirement-T-10");
  await t10.scrollIntoViewIfNeeded();
  const desktop = await page.evaluate(() => {
    const row = document.querySelector("#requirement-T-10");
    if (!row) throw new Error("T-10 row is missing from the A–Z report");
    return {
      resultSummary: document.querySelector("#results")?.textContent?.trim() ?? "",
      totalRows: document.querySelectorAll(".requirement").length,
      checkedRows: document.querySelectorAll('.requirement .check[aria-label="Checked"]').length,
      t10State: row.querySelector(".state")?.textContent?.trim() ?? "",
      t10Check: row.querySelector(".check")?.getAttribute("aria-label") ?? "",
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    };
  });
  if (desktop.resultSummary !== "375 of 375 requirements shown. Unchecked items remain open.") throw new Error(`Report summary mismatch: ${desktop.resultSummary}`);
  if (desktop.totalRows !== 375 || desktop.checkedRows !== 7 || desktop.t10State !== "verified" || desktop.t10Check !== "Checked") {
    throw new Error(`A–Z T-10 update mismatch: ${JSON.stringify(desktop)}`);
  }
  await page.screenshot({ path: resolve(output, "coverage-t10-checked-desktop.png"), fullPage: false });

  await page.setViewportSize({ width: 390, height: 844 });
  await t10.scrollIntoViewIfNeeded();
  const mobile = await page.evaluate(() => ({ viewportWidth: innerWidth, documentWidth: document.documentElement.scrollWidth, t10Visible: Boolean(document.querySelector("#requirement-T-10")) }));
  if (mobile.documentWidth > mobile.viewportWidth || !mobile.t10Visible) throw new Error(`Mobile report layout failed: ${JSON.stringify(mobile)}`);
  await page.screenshot({ path: resolve(output, "coverage-t10-checked-mobile.png"), fullPage: false });
  if (browserErrors.length) throw new Error(`Browser errors: ${browserErrors.join(" | ")}`);

  const report = { result: "PASS", checkout, branch, head, route: "/industry-coverage/index.html", routeStatus: 200, desktop, mobile, browserErrors };
  writeFileSync(resolve(output, "coverage-route-results.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  const report = { result: "FAIL", checkout, branch, head, browserErrors, error: error instanceof Error ? error.stack : String(error) };
  writeFileSync(resolve(output, "coverage-route-results.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stderr.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
