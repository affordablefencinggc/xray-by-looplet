import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const output = resolve("proof/growth/2026-10-18-audit-to-az/evidence-sc-01h");
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
  ...(process.platform === "win32" ? { channel: "msedge" } : {}),
});

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error?.message || error)));
  const response = await page.goto("http://127.0.0.1:8080/industry-coverage/index.html", {
    waitUntil: "domcontentloaded",
  });
  if (response?.status() !== 200) throw new Error(`Report returned HTTP ${response?.status() ?? 0}`);

  const counts = (await page.locator(".counts").innerText()).replaceAll(/\s+/g, " ").trim();
  if (!counts.includes("375") || !counts.includes("68")) throw new Error(`Unexpected report counts: ${counts}`);
  const summary = page.locator("details > summary").first();
  await summary.click();
  const row = page.locator("tr").filter({ hasText: "AF-28" }).first();
  const rowText = (await row.innerText()).replaceAll(/\s+/g, " ").trim();
  if (!/Animate a reversible, cumulative construction sequence/i.test(rowText)) {
    throw new Error("AF-28 animation acceptance is missing from the rendered crosswalk row");
  }
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(output, "crosswalk-af28-desktop.png") });

  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await page.evaluate(() => {
    const region = document.querySelector('[aria-label="Full app audit to A–Z crosswalk"]');
    return {
      viewportWidth: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      tableRegionClientWidth: region?.clientWidth ?? 0,
      tableRegionScrollWidth: region?.scrollWidth ?? 0,
    };
  });
  if (mobile.documentWidth > mobile.viewportWidth + 1) throw new Error("Report has page-level horizontal overflow at mobile width");
  if (mobile.tableRegionScrollWidth <= mobile.tableRegionClientWidth) throw new Error("Expected crosswalk table to scroll within its labelled mobile region");
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(output, "crosswalk-mobile.png") });
  if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);

  const report = {
    result: "PASS",
    routeStatus: response.status(),
    counts,
    renderedAf28: rowText,
    mobile,
    browserErrors: errors,
    screenshots: ["crosswalk-af28-desktop.png", "crosswalk-mobile.png"],
    fixture: "Generated public coverage report only; no project document was opened.",
  };
  writeFileSync(resolve(output, "browser-results.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  await browser.close();
}
