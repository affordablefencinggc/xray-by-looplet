// T-14 tick-prep: look-only phone views (390x844 and 820x1180, touch) of Takeoff > Measure with the same synthetic SC10 job the journey seeds.
// The user's multi-view-audit frame cannot host this app headless ($_TSR is not defined, recorded 2026-11-06), so each size is its own
// headless context. Nothing is pressed except the Takeoff and Measure tabs and taps on two Choose boxes plus Preview (which writes nothing);
// no Apply, Save or Delete. Prints what it reads; captures go to runs-phone/.
//   node phone-look.mjs <base url>
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";
import { openMeasure } from "./t14-lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8132/";
const outDir = join(import.meta.dirname, "..", "runs-phone"); mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const results = [];
for (const vp of [{ name: "phone-390x844", width: 390, height: 844 }, { name: "tablet-portrait-820x1180", width: 820, height: 1180 }]) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
  await page.evaluate("(" + SEED + ")(\"job-t14-phone-look\",\"10000000-0000-4000-8000-000000000015\",\"t14-phone\")");
  await openMeasure(page);
  const section = page.locator('section[aria-label="Takeoff items"]');
  for (const label of ["Measured wall A", "Measured wall B"]) { const box = section.getByLabel(`Choose ${label}`, { exact: true }); await box.scrollIntoViewIfNeeded(); await box.tap(); }
  const bar = section.locator('[aria-label="Assign the chosen measurements"]');
  await bar.scrollIntoViewIfNeeded();
  const preview = bar.getByRole("button", { name: "Preview", exact: true });
  const read = await bar.evaluate((el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), width: innerWidth, text: el.innerText.replace(/\s+/g, " ").slice(0, 300) }; });
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  await page.screenshot({ path: join(outDir, `${vp.name}-01-two-chosen-bulk-bar.png`) });
  results.push({ viewport: vp.name, bulkBar: read, previewButtonVisible: await preview.isVisible(), pageScrollsSideways: sideways, errors });
  await context.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 2));
