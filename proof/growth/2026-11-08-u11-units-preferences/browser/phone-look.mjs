// U-11 look-only pass at 390x844 and 820x1180 (headless Chromium, fresh context per size, synthetic data, nothing asserted).
// What is looked at: the Units choice in Settings, and an imperial typed pack size that is refused (13' 14") with the text kept. For each: is the sentence inside the window, is the typed text kept, does the
// page scroll sideways. These two sizes are LOOK-ONLY (the project's browser evidence is 1280x800 and 834x1112); the multi-view-audit device frame cannot host this app headless ($_TSR error), so these are
// plain viewports and not the frame.
//   node phone-look.mjs <base url>
import { join } from "node:path";
import { chromium } from "playwright";
import { bootPage, clean, finish, makeEvidence, shotWriter } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8128/";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const resultPath = join(import.meta.dirname, "phone-look.json");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic U-11 source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const SIZES = [{ name: "phone-390x844", width: 390, height: 844 }, { name: "tablet-820x1180", width: 820, height: 1180 }];
const evidence = makeEvidence({ schema: "xray.u11.phone-look/v1", baseUrl, mode: "look-only", repoRoot, sourcePaths: ["src/studio/units.ts", "src/studio/UnitChoice.tsx", "src/studio/TakeoffItemsView.tsx"] });
const shot = shotWriter({ packageDir, evidence, red: false });
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const sideways = (page) => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
const where = async (loc, page) => { const b = await loc.first().boundingBox().catch(() => null); const vh = page.viewportSize().height; return b ? { top: Math.round(b.y), bottom: Math.round(b.y + b.height), inWindow: b.y >= 0 && b.y + b.height <= vh } : null; };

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
    await attempt("units-panel", async () => {
      await page.getByRole("button", { name: "Settings", exact: true }).first().click(); await page.waitForTimeout(600);
      const aside = page.locator("aside.workspace-settings");
      await aside.getByRole("button", { name: "Measurement", exact: true }).click(); await page.waitForTimeout(400);
      const fs = aside.locator("fieldset.unit-choice");
      await fs.getByRole("radio", { name: /^Imperial/ }).click(); await page.waitForTimeout(500);
      look("units-panel", { text: squash(await fs.innerText()).slice(0, 220), imperialChecked: await fs.getByRole("radio", { name: /^Imperial/ }).isChecked(), where: await where(fs, page), sidewaysPx: await sideways(page) });
      await shot(page, vp.name, "08-units-panel-imperial.png", "Settings > Measurement > Units with Imperial chosen at " + vp.name);
      await aside.getByRole("button", { name: /Close/ }).first().click().catch(async () => { await page.keyboard.press("Escape"); }); await page.waitForTimeout(600);
    });
    await attempt("imperial-refused-pack", async () => {
      await page.getByLabel("Main workflow").getByRole("button", { name: "Drawings", exact: true }).click(); await page.waitForTimeout(800);
      await openSyntheticDrawing(page, "u11-phone-source.svg", SVG); await page.waitForTimeout(1200);
      await page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }).click(); await page.waitForTimeout(1200);
      const form = page.locator('form[aria-label="Add a takeoff item"]'), pack = form.locator('input[placeholder*="pack"]');
      await form.getByLabel("Item name").fill("Bad pack"); await pack.fill(`13' 14"`);
      await form.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(600);
      const s = form.getByText(/Inches after feet must be less than 12/);
      await s.first().scrollIntoViewIfNeeded().catch(() => {});
      look("imperial-refused-pack", { sentence: (await s.count()) >= 1, where: await where(s, page), packKept: await pack.inputValue(), nameKept: await form.getByLabel("Item name").inputValue(), sidewaysPx: await sideways(page) });
      await shot(page, vp.name, "09-imperial-refused-pack.png", "an imperial pack of 13 ft 14 in refused at " + vp.name, ".takeoff-item-form");
    });
    look("browser-errors", errors.map(clean).slice(0, 4));
    await context.close();
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { await browser?.close(); }
console.log("U-11 phone look " + evidence.result + (evidence.failure ? " " + evidence.failure.slice(0, 300) : ""));
