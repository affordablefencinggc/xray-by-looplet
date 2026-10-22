// Verifies the "Go to a section" lists added to the priced worksheet and to the assistant settings, at both viewports, with real clicks.
// Synthetic data only: a one-rate supplier CSV and a deterministic provider status. Writes captures under runs/ and a result JSON.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const here = import.meta.dirname, root = resolve(here, "..", "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const FIXTURE = join(root, "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv");
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const result = { schema: "xray.where-to-see-it.jump-lists/v1", startedAt: new Date().toISOString(), baseUrl, checks: [], captures: [], result: "RUNNING" };
const shot = async (page, vp, name, note) => { const path = join(here, "..", "runs", vp.name, name); mkdirSync(dirname(path), { recursive: true }); await page.screenshot({ path }); result.captures.push({ file: `runs/${vp.name}/${name}`, viewport: `${vp.width}x${vp.height}`, note }); };

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.route("**/api/minimax-ai", (route) => route.fulfill({ json: { provider: "minimax", model: "MiniMax-M2", configured: true, available: true, message: "Deterministic test fixture" } }));
    await page.route("**/api/voice", (route) => route.fulfill({ json: { available: true, configured: true } }));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);

    // Estimate: import a rate, price a line, open the priced worksheet.
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    const section = page.locator('section[aria-label="Project price books"]');
    await section.waitFor({ timeout: 60_000 });
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(FIXTURE);
    await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("QA AUD rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.getByLabel("Currency code", { exact: true }).fill("AUD");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic walkthrough");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(1000);
    await section.getByRole("button", { name: /^Library/ }).click();
    await page.waitForTimeout(300);
    const card = section.locator("article", { hasText: "QA AUD rates" });
    await card.getByText(/^Browse 1 rates/).click();
    await card.getByRole("button", { name: "Use rate" }).first().click();
    await page.waitForTimeout(400);
    await section.getByLabel("Quantity (ea)", { exact: true }).fill("10");
    await section.getByRole("button", { name: "Add reviewed priced line" }).click();
    await page.waitForTimeout(900);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(900);

    const jump = section.locator('nav[aria-label="Go to a section"]');
    await jump.waitFor({ timeout: 10_000 });
    const names = (await jump.locator("button").allInnerTexts()).map((t) => t.trim());
    for (const expected of ["Draft quote", "Preliminaries", "Scenarios", "Supplier comparison", "Escalation", "Discount and margin"]) assert.ok(names.includes(expected), `the jump list names ${expected}: ${names.join(", ")}`);
    await shot(page, vp, "01-estimate-go-to-list.png", "the priced worksheet opens with a Go to list of its sections");
    await jump.getByRole("button", { name: "Discount and margin", exact: true }).click();
    await page.waitForTimeout(500);
    const top = await page.evaluate(() => document.querySelector('[aria-label="Discount, contingency and margin"]').getBoundingClientRect().top);
    assert.ok(top >= 0 && top < vp.height * 0.5, `Discount, contingency and margin is brought into view (top ${Math.round(top)}px of ${vp.height})`);
    await shot(page, vp, "02-estimate-after-jump.png", "after Go to > Discount and margin the section is at the top of the screen");
    result.checks.push({ viewport: vp.name, estimate: { listed: names, discountTopPx: Math.round(top) } });

    // Assistant settings: the drawer is long; the list reaches each part in one click.
    await page.getByRole("button", { name: /Live assistant/ }).first().click();
    await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Assistant settings" }).click();
    await page.waitForTimeout(900);
    const assistantJump = page.locator('nav[aria-label="Go to a section"]').last();
    await assistantJump.waitFor({ timeout: 10_000 });
    const sections = (await assistantJump.locator("button").allInnerTexts()).map((t) => t.trim());
    assert.deepEqual(sections, ["Execution limits", "Cost reporting", "Provider connection", "Voice"]);
    await shot(page, vp, "03-assistant-settings-go-to-list.png", "the assistant settings open with a Go to list");
    const inView = async (selector) => page.evaluate((sel) => { const el = document.querySelector(sel), panel = document.querySelector(".live-assistant-body"); const r = el.getBoundingClientRect(), p = panel.getBoundingClientRect(); return r.top >= p.top - 1 && r.top < p.bottom - 20; }, selector);
    const reached = {};
    for (const [label, selector] of [["Cost reporting", '[aria-label="Cost reporting"]'], ["Provider connection", "#assistant-provider-status"], ["Voice", '[aria-label="Deepgram voice"]']]) {
      await assistantJump.getByRole("button", { name: label, exact: true }).click();
      await page.waitForTimeout(400);
      reached[label] = await inView(selector);
      assert.equal(reached[label], true, `${label} is brought into view inside the drawer`);
      if (label === "Cost reporting") await shot(page, vp, "04-assistant-after-jump-to-cost-reporting.png", "Go to > Cost reporting lands on the cost-rate fields");
    }
    result.checks.push({ viewport: vp.name, assistant: { listed: sections, reached } });
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), [], "no console errors");
    console.log(`[${vp.name}] estimate list ${names.length} items, discount at ${Math.round(top)}px; assistant list ${sections.length} items, all reached`);
    await context.close();
  }
  result.result = "PASS";
} catch (error) {
  result.result = "FAIL"; result.failure = String(error?.message ?? error).split("\n").slice(0, 3).join(" | "); process.exitCode = 1;
  console.error(result.failure);
} finally {
  result.finishedAt = new Date().toISOString();
  writeFileSync(join(here, "jump-lists.json"), JSON.stringify(result, null, 2) + "\n");
  await browser.close();
}
