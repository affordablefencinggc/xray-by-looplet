// Re-walk 29 probe: the tool names behind Takeoff > Measure tools and Design > Architectural workspace after a refusal. Evidence only, headless.
// Usage: node probe-tools.mjs <baseUrl> <outDir> [width height]
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl = "http://127.0.0.1:8121/", outDir = ".", w = "1280", h = "800"] = process.argv.slice(2);
const fixture = join(resolve(import.meta.dirname, "..", "..", "..", ".."), "proof", "growth", "2026-10-26-plan-styles", "fixture", "Plan-Style-D-Thick-Stroke.pdf");
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 })).newPage();
page.setDefaultTimeout(60_000);
const visible = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent).map((e) => (e.getAttribute("aria-label") || e.getAttribute("title") || e.textContent).replace(/\s+/g, " ").trim().slice(0, 100)).filter(Boolean), sel);
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(1500);
const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
await chooser.setFiles(fixture);
await page.waitForTimeout(3500);
const out = {};
await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
await page.waitForTimeout(2000);
out.takeoffBefore = await visible("button, label, h2, h3");
await page.getByRole("button", { name: "Expand measurement tools" }).click().catch((e) => (out.expandError = e.message));
await page.waitForTimeout(800);
out.takeoffTools = await visible("button, label");
out.takeoffScaleBox = await page.evaluate(() => [...document.querySelectorAll("input")].filter((e) => e.offsetParent).map((e) => (e.getAttribute("aria-label") || e.placeholder || e.name) + "=" + e.value));
await page.screenshot({ path: join(outDir, "tools-takeoff.png") });
await page.getByRole("button", { name: "Design", exact: true }).first().click();
await page.waitForTimeout(1500);
await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
await page.waitForTimeout(2500);
out.designArch = await visible("button, label, h2, h3");
out.designArchText = (await page.evaluate(() => document.querySelector("main")?.innerText ?? document.body.innerText)).slice(0, 3000);
await page.screenshot({ path: join(outDir, "tools-design-arch.png") });
writeFileSync(join(outDir, "tools.json"), JSON.stringify(out, null, 2));
await browser.close();
