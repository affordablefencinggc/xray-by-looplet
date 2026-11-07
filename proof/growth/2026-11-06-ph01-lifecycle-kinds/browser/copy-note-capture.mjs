// PH-01 kinds, one extra capture (not part of the pinned journey ph01-kinds.mjs): the sentence the copy preview prints for a classified element.
// Capture 12 of the journey (c-copy-preview) shows only the top of the Move, rotate, scale or copy panel; the preview is below the visible area.
// This script classifies the Ground slab as New, adds a level, asks to copy the slab to it and captures the preview with its sentence, at both sizes.
//   node copy-note-capture.mjs <baseUrl>
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { boot, openDesignWorkspace, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const packageDir = dirname(import.meta.dirname);
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8122/";
const browser = await chromium.launch({ headless: true });
const out = { schema: "xray.ph01.copy-note/v1", baseUrl, runs: [] };
for (const vp of viewports) {
  const errors = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  await openDesignWorkspace(page);
  await page.locator(".alteration-panel summary").click();
  const row = page.locator(".alteration-table tbody tr").filter({ has: page.getByRole("button", { name: "Ground slab", exact: true }) });
  await row.getByRole("button", { name: "Ground slab", exact: true }).click();
  await page.getByLabel("Alteration work status").selectOption("new");
  await page.locator(".alteration-editor textarea").first().fill("Synthetic brief B-PH01K new floor slab");
  await page.getByRole("button", { name: "Apply work status" }).click();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "Level", exact: true }).click();
  await page.waitForFunction(() => document.querySelector('select[aria-label="Design level"]')?.options.length === 2);
  await page.getByLabel("Design level").selectOption({ index: 0 });
  await page.waitForTimeout(700);
  await row.getByRole("button", { name: "Ground slab", exact: true }).click();
  const summary = page.locator("details.arch-transform > summary");
  await summary.scrollIntoViewIfNeeded();
  if ((await page.locator("details.arch-transform").getAttribute("open")) === null) await summary.click();
  await page.getByLabel("Copy as").selectOption("level");
  await page.getByLabel("Put the copy on level").selectOption({ label: "Level 1" });
  await page.getByRole("button", { name: "Copy…", exact: true }).click();
  const note = page.getByText("Copies start as new work", { exact: false }).first();
  await note.waitFor();
  await note.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForTimeout(400);
  const text = (await note.innerText()).replace(/\s+/g, " ").trim();
  const file = join(packageDir, "runs-green", vp.name, "20-copy-preview-note.png");
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  out.runs.push({ viewport: vp.name, note: text, errors });
  await context.close();
}
await browser.close();
writeFileSync(join(import.meta.dirname, "copy-note-capture.json"), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.runs.map((r) => [r.viewport, r.note, r.errors.length])));
