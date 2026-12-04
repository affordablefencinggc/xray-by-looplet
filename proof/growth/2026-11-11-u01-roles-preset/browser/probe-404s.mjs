// A probe: which requests fail on the development server the package's journeys ran against?
//   node probe-404s.mjs <base url>
import { chromium } from "playwright";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8142/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const bad = [];
page.on("response", (r) => { if (r.status() >= 400) bad.push(r.status() + " " + r.request().method() + " " + r.url()); });
page.on("requestfailed", (r) => bad.push("FAILED " + r.url() + " " + (r.failure()?.errorText ?? "")));
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
await page.waitForTimeout(4000);
console.log("bad responses:");
for (const b of bad) console.log("  " + b);
if (!bad.length) console.log("  none");
await browser.close();
