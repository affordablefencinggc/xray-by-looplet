// Re-walk 31 follow-up: does starting a new project, then reopening the first one, keep the first project's recorded view? Evidence only, headless.
// Usage: node project-switch.mjs <baseUrl> <outDir> [width height]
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
const out = { viewport: `${w}x${h}`, errors: [], steps: [] };
page.on("pageerror", (e) => out.errors.push("pageerror: " + e.message.slice(0, 200)));
page.on("console", (m) => { if (m.type() === "error") out.errors.push("console: " + m.text().slice(0, 200)); });
const ready = async () => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000); };
const keys = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record")).map((k) => k.slice(-12)));
const job = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id.slice(-12));
const render = async () => {
  await page.getByRole("navigation").getByRole("button", { name: "Visualise", exact: true }).first().click().catch(async () => { await page.keyboard.press("Escape"); await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); });
  await page.waitForTimeout(1200); await page.getByRole("button", { name: "Renders", exact: true }).first().click(); await page.waitForTimeout(1500);
  return { line: await page.locator("[data-snapshot-selection]").first().innerText().catch(() => null), restore: await page.getByRole("button", { name: "Restore camera in Model" }).isEnabled().catch(() => null) };
};
const step = async (name, extra = {}) => { out.steps.push({ name, job: await job(), keys: await keys(), ...extra }); };
try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" }); await ready();
  await openRuffles(page, repoRoot);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Renders", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByLabel("Snapshot note").fill("Project one view");
  await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(800);
  await step("recorded in project one", await render());
  await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.locator("button.workspace-plan-new-btn").first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Save and start new project" }).click(); await page.waitForTimeout(4000); await ready();
  await step("after Save and start new project");
  await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(1500);
  out.projectDialogButtons = await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent && b.closest("[role=dialog], .workspace-dialog, dialog")).map((b) => (b.disabled ? "(off) " : "") + b.textContent.replace(/\s+/g, " ").trim()).slice(0, 40));
  await page.screenshot({ path: join(outDir, `project-switch-dialog-${w}.png`) });
  await page.getByRole("button", { name: "Project library", exact: true }).click(); await page.waitForTimeout(1500);
  out.libraryText = (await page.locator(".project-library-actions").first().locator("xpath=ancestor::*[3]").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 400);
  const open = page.locator(".project-library-actions button:not([disabled])", { hasText: /^Open$/ });
  out.openButtons = await open.count();
  if (out.openButtons) { await open.first().click(); await page.waitForTimeout(4000); await ready().catch(() => {}); }
  await step("after reopening project one", await render());
  await page.screenshot({ path: join(outDir, `project-switch-back-render-${w}.png`) });
} catch (e) { out.error = e.message.slice(0, 300); }
writeFileSync(join(outDir, `project-switch-${w}.json`), JSON.stringify(out, null, 2));
await browser.close();
console.log(JSON.stringify(out, null, 1));
