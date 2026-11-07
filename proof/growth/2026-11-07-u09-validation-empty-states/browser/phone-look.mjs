// U-09 look-only pass at phone and large-phone/small-tablet widths (390x844 and 820x1180), headless Chromium, a fresh context per size, synthetic data only.
// What this is: the same four refusals as u09-typed-journey.mjs (a refused number, an empty required field, an empty list, a refused import) done once at the two look-only sizes, with the
// capture, whether the sentence is inside the window, whether what was typed is still there, and whether the page scrolls sideways. It asserts nothing: these two sizes are LOOK-ONLY
// (the project's browser evidence is 1280x800 and 834x1112). The multi-view-audit device frame cannot host this app headless ($_TSR error), so these are plain viewports, not the frame.
//   node phone-look.mjs <base url>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { bootPage, clean, finish, makeEvidence, shotWriter } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8128/";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const resultPath = join(import.meta.dirname, "phone-look.json");
const work = join(repoRoot, "node_modules", ".cache", "w-tmp", "u09-typed"); mkdirSync(work, { recursive: true });
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic U-09 source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const TEXT_CSV = join(work, "shopping-list.csv"); writeFileSync(TEXT_CSV, "milk, bread, eggs\nthis is not a price sheet\n");
const SIZES = [{ name: "phone-390x844", width: 390, height: 844 }, { name: "tablet-820x1180", width: 820, height: 1180 }];
const evidence = makeEvidence({ schema: "xray.u09.phone-look/v1", baseUrl, mode: "look-only", repoRoot, sourcePaths: ["src/studio/TakeoffItemsView.tsx", "src/studio/pricing/TypedRateForm.tsx", "src/studio/pricing/PriceBookPanel.tsx"] });
const shot = shotWriter({ packageDir, evidence, red: false });
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
const tab = async (page, name) => { await MAIN(page, name).click(); await page.waitForTimeout(1000); };
const DIALOGS = 'dialog[open], [role="dialog"]';
async function closeDialogs(page) {
  for (let i = 0; i < 6; i++) {
    const open = page.locator(DIALOGS);
    if (!(await open.count())) return;
    const closer = open.last().getByRole("button", { name: /^Close/ }).first();
    if (await closer.count()) await closer.click().catch(() => {}); else await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
}
async function typeInto(page, locator, text) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A"); if (text === "") await page.keyboard.press("Delete"); else await page.keyboard.type(text, { delay: 6 }); }
const sideways = (page) => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth) }));
const inWindow = async (loc, page) => { const b = await loc.first().boundingBox().catch(() => null); const vh = page.viewportSize().height; return b ? { top: Math.round(b.y), bottom: Math.round(b.y + b.height), inWindow: b.y >= 0 && b.y + b.height <= vh } : null; };

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.looks = [];
  for (const vp of SIZES) {
    const errors = [];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors); page.setDefaultTimeout(20000);
    const look = (id, value) => { evidence.looks.push({ size: vp.name, id, value }); console.log(`[${vp.name}] ${id} = ${JSON.stringify(value).slice(0, 300)}`); };
    const attempt = async (id, fn) => { try { await fn(); } catch (e) { look(id + "-could-not-be-reached", squash(String(e.message ?? e)).slice(0, 240)); } };

    await attempt("empty-library-bin", async () => {
      await MAIN(page, "Project").click(); await page.waitForTimeout(600);
      await page.getByRole("dialog").getByRole("button", { name: "Project library", exact: true }).first().click(); await page.waitForSelector(".project-library"); await page.waitForTimeout(800);
      await page.getByRole("button", { name: "Recycle bin", exact: true }).last().click(); await page.waitForTimeout(600);
      const s = page.getByText("The recycle bin is empty.");
      look("empty-library-bin", { sentence: (await s.count()) === 1, where: await inWindow(s, page), sideways: await sideways(page) });
      await shot(page, vp.name, "09-empty-recycle-bin.png", "empty recycle bin at " + vp.name);
      await closeDialogs(page);
    });

    await attempt("takeoff-refused-add", async () => {
      await tab(page, "Drawings");
      await openSyntheticDrawing(page, "u09-phone-source.svg", SVG); await page.waitForTimeout(1200);
      await tab(page, "Takeoff");
      const name = page.getByPlaceholder("e.g. Boundary fence"), pack = page.getByPlaceholder("e.g. 6 m length, 10 m2 pack");
      await typeInto(page, name, "Keep this item name"); await typeInto(page, pack, "0");
      await page.getByRole("button", { name: "Add item" }).click(); await page.waitForTimeout(600);
      const s = page.locator(".takeoff-item-form").getByText("A length must be more than zero.");
      await s.first().scrollIntoViewIfNeeded().catch(() => {});
      look("takeoff-refused-add", { sentence: (await s.count()) >= 1, where: await inWindow(s, page), nameKept: await name.inputValue(), packKept: await pack.inputValue(), sideways: await sideways(page) });
      await shot(page, vp.name, "10-takeoff-refused-add.png", "Add item refused at " + vp.name, ".takeoff-item-form");
    });

    await attempt("typed-rate-bad-quantity", async () => {
      await tab(page, "Estimate");
      const form = page.locator('form[aria-label="Price a line with your own rate"]').first(); await form.scrollIntoViewIfNeeded();
      await typeInto(page, form.getByLabel("What is it", { exact: true }), "Posts"); await typeInto(page, form.getByLabel("Quantity", { exact: true }), "abc");
      await typeInto(page, form.getByLabel("Unit", { exact: true }), "m"); await typeInto(page, form.getByLabel(/^Your rate for one unit/), "85");
      await form.getByRole("button", { name: "Add priced line" }).click(); await page.waitForTimeout(600);
      const s = form.getByText(/The quantity must be a plain number/);
      look("typed-rate-bad-quantity", { sentence: (await s.count()) >= 1, where: await inWindow(s, page), qtyKept: await form.getByLabel("Quantity", { exact: true }).inputValue(), sideways: await sideways(page) });
      await shot(page, vp.name, "11-typed-rate-bad-quantity.png", "typed-rate line refused at " + vp.name, 'form[aria-label="Price a line with your own rate"]');
    });

    await attempt("price-import-refused-file", async () => {
      const section = page.locator('section[aria-label="Project price books"]');
      await section.getByRole("button", { name: "Import price sheet" }).click(); await page.waitForTimeout(500);
      await section.locator('input[aria-label="Supplier price file"]').setInputFiles(TEXT_CSV); await page.waitForTimeout(900);
      const s = section.locator('[role="alert"]', { hasText: "Import blocked" });
      const before = await inWindow(s, page);
      look("price-import-refused-file", { sentence: (await s.count()) >= 1, whereWithoutScrolling: before, sideways: await sideways(page) });
      await shot(page, vp.name, "12-price-import-refused-file.png", "refused file at " + vp.name, '[aria-label="Project price books"] .price-notice[role="alert"]');
    });

    look("browser-errors", errors.map(clean).slice(0, 4));
    await context.close();
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { await browser?.close(); }
console.log("U-09 phone look " + evidence.result + (evidence.failure ? " " + evidence.failure.slice(0, 300) : ""));
