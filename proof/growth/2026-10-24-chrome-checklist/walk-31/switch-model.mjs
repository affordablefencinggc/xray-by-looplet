// Re-walk 31 follow-up: a view recorded on the Ruffles prepared reconstruction, then the same source shown as "Current drawing - automatic 3D trace".
// What does the Render page offer, can Record camera record the plan trace, and what does Restore open? Evidence only, headless.
// Usage: node switch-model.mjs <baseUrl> <outDir> [width height]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openRuffles, repoRootOf } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const [baseUrl = "http://127.0.0.1:8121/", outDir = ".", w = "1280", h = "800"] = process.argv.slice(2);
const repoRoot = repoRootOf(import.meta.url);
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const page = await context.newPage(); page.setDefaultTimeout(60000);
const out = { viewport: `${w}x${h}`, errors: [] };
page.on("pageerror", (e) => out.errors.push("pageerror: " + e.message.slice(0, 200)));
page.on("console", (m) => { if (m.type() === "error") out.errors.push("console: " + m.text().slice(0, 200)); });
const card = async () => ({ line: await page.locator("[data-snapshot-selection]").first().innerText().catch(() => null), scene: await page.locator("text=/^Scene /").first().innerText().catch(() => null),
  record: await page.getByRole("button", { name: "Record camera", exact: true }).isEnabled(), restore: await page.getByRole("button", { name: "Restore camera in Model" }).isEnabled(),
  camera: await page.getByText(/Camera brief/).first().locator("..").innerText().catch(() => null) });
const go = async (name) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1500); };
try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
  await openRuffles(page, repoRoot);
  await go("Visualise"); await go("Renders");
  await page.getByLabel("Snapshot note").fill("Recorded on the reconstruction");
  await go("Record camera");
  out.recorded = await card();
  await go("Visualise"); await go("3D viewer");
  await page.getByRole("button", { name: /automatic 3D trace/ }).first().click(); await page.waitForTimeout(1000);
  await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return !s || s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 150000 }).catch(() => {});
  await page.waitForTimeout(2000);
  out.traceShown = await page.evaluate(() => ({ liveStatus: document.querySelector("section.live-wireframe")?.getAttribute("data-live-status") ?? null, status: document.querySelector("section.live-wireframe .live-wireframe-status")?.textContent?.replace(/\s+/g, " ").slice(0, 200) ?? null }));
  await page.screenshot({ path: join(outDir, `switch-model-trace-${w}.png`) });
  await go("Renders");
  out.withTraceShown = await card();
  await page.screenshot({ path: join(outDir, `switch-model-render-page-${w}.png`) });
  await page.getByLabel("Snapshot note").fill("Pressed while the trace was showing");
  if (out.withTraceShown.record) { await go("Record camera"); out.recordWhileTrace = await card(); }
  await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(5000);
  out.afterRestore = await page.evaluate(() => ({ prepared: !!document.querySelector(".building-canvas canvas"), trace: !!document.querySelector("section.live-wireframe canvas"), pressed: [...document.querySelectorAll("button[aria-pressed=true]")].map((b) => b.textContent.replace(/\s+/g, " ").trim()).slice(0, 8) }));
  await page.screenshot({ path: join(outDir, `switch-model-after-restore-${w}.png`) });
} catch (e) { out.error = e.message.slice(0, 300); }
writeFileSync(join(outDir, `switch-model-${w}.json`), JSON.stringify(out, null, 2));
await browser.close();
console.log(JSON.stringify(out, null, 1));
