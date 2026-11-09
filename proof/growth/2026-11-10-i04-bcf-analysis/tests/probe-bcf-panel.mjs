// Probe: what the BCF issues tab offers (checkbox labels, buttons) and whether the CAD exchange bar with Export IFC is on screen at the same time.   node probe-bcf-panel.mjs [<base url>]
import { chromium } from "playwright";
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8121/";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage(); page.setDefaultTimeout(30000);
await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
await page.getByRole("button", { name: "Design", exact: true }).first().click();
await page.getByRole("button", { name: "Architectural workspace" }).click();
await page.locator("svg.architect-plan").waitFor();
await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(1500);
await page.getByRole("button", { name: "BCF issues", exact: true }).click();
const panel = page.getByRole("region", { name: "BCF issue exchange" }); await panel.waitFor();
console.log("panel text:", (await panel.innerText()).replace(/\s+/g, " ").slice(0, 900));
console.log("checkboxes:", JSON.stringify(await panel.getByRole("checkbox").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? e.closest("label")?.innerText.trim()))));
console.log("buttons in panel:", JSON.stringify(await panel.getByRole("button").allInnerTexts()));
console.log("Export IFC buttons on the page:", await page.getByRole("button", { name: "Export IFC", exact: true }).count(), "visible:", await page.getByRole("button", { name: "Export IFC", exact: true }).first().isVisible().catch(() => false));
await browser.close();
