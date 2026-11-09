// E-06: remove a whole price book from the priced lines, keeping a chosen line, and undo. Headless Chromium, real clicks and keys, both sizes.
// Estimate > Price a line with your own rate: "Synthetic post" twice (quantities 3 and 5, the same typed-rate book) and "Synthetic rail" once (another
// book). Remove a price book from the priced lines: choose the post book, Preview removal (2 lines), keep the quantity-5 line, Remove 1 line. The worksheet
// keeps the rail and the kept post. Reload: the undo is still offered. Undo last removal: the removed line is back in its original place.
//   node e06-remove-book.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `e06-red${tag ? "-" + tag : ""}.json` : "e06-history-field-copy.json");
const evidence = makeEvidence({ schema: "xray.e06.remove-book/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/priceBookApply.ts", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/RemovePriceBookSection.tsx", "src/studio/pricing/ApplyRevisionSection.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
async function addTypedRate(page, description, quantity, rate) {
  const details = page.locator("details.price-typed-details");
  if (!(await details.evaluate((el) => el.open))) { await details.locator("summary").click(); await page.waitForFunction(() => document.querySelector("details.price-typed-details")?.open === true); }
  await typeText(page.getByLabel("What is it", { exact: true }), description);
  await typeText(page.getByLabel("Quantity", { exact: true }), quantity);
  await typeText(page.getByLabel("Unit", { exact: true }), "each");
  await typeText(page.getByLabel("Your rate for one unit (AUD)", { exact: true }), rate);
  await chooseByKeyboard(page.locator("label").filter({ hasText: "Is tax in that rate?" }).locator("select"), "exclusive");
  await typeText(page.getByLabel("Tax percent (optional)", { exact: true }), "10");
  await page.getByRole("button", { name: "Add priced line", exact: true }).click();
  await page.waitForTimeout(900);
}
const worksheet = (page) => page.evaluate(() => { for (const [k, v] of Object.entries(localStorage)) if (k.startsWith("xray:price-books:v1:")) { const l = JSON.parse(v); return { lines: l.worksheet.map((w) => [w.id, w.quantity]), lastRemoval: (l.removals?.at(-1) ?? l.lastRemoval)?.lines.length ?? 0 }; } return null; });

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.locator('form[aria-label="Price a line with your own rate"]').waitFor({ state: "visible" });
      await addTypedRate(page, "Synthetic post", "3", "20");
      await addTypedRate(page, "Synthetic rail", "4", "7");
      await addTypedRate(page, "Synthetic post", "5", "20");
      const before = await worksheet(page);
      note("three-priced-lines", JSON.stringify(before), before.lines.length === 3 && JSON.stringify(before.lines.map((l) => l[1])) === JSON.stringify(["3", "4", "5"]));
      const section = page.locator('[aria-label="Remove a price book from the priced lines"]');
      await section.scrollIntoViewIfNeeded();
      const select = section.getByLabel("Price book to remove", { exact: true });
      const postBook = await select.evaluate((el) => [...el.options].find((o) => o.text.includes("Synthetic post"))?.value ?? "");
      await chooseByKeyboard(select, postBook);
      await section.getByRole("button", { name: "Preview removal", exact: true }).click(); await page.waitForTimeout(500);
      let counts = clean(await section.locator("[data-removal-counts]").innerText());
      note("preview-lists-both-post-lines-and-not-the-rail", counts, /^2 will be removed/.test(counts) && (await section.locator("[data-removal-status]").count()) === 2);
      const cards = section.locator("[data-removal-status]");
      const second = cards.nth(1);
      note("the-second-card-is-the-quantity-5-line", clean(await second.innerText()), /^.*\n?5 at 20\.00/m.test(await second.innerText()));
      await second.getByRole("checkbox").check(); await page.waitForTimeout(300);
      counts = clean(await section.locator("[data-removal-counts]").innerText());
      note("keeping-one-leaves-one-to-remove", counts, /^1 will be removed . 1 kept by you/.test(counts) || counts.startsWith("1 will be removed"));
      await section.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-removal-preview-one-kept.png", "removal preview for the Synthetic post book: two lines, the quantity-5 line kept");
      await section.getByRole("button", { name: "Remove 1 line", exact: true }).click(); await page.waitForTimeout(900);
      const after = await worksheet(page);
      note("one-line-removed-the-rail-and-the-kept-post-stay", JSON.stringify(after), JSON.stringify(after.lines) === JSON.stringify([before.lines[1], before.lines[2]]) && after.lastRemoval === 1);
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
      const sectionAgain = page.locator('[aria-label="Remove a price book from the priced lines"]');
      await sectionAgain.scrollIntoViewIfNeeded();
      const lastText = clean(await sectionAgain.locator("[data-last-removal]").innerText());
      note("after-a-reload-the-undo-is-still-offered", lastText, /Last removal: .*Synthetic post.*, 1 line\./.test(lastText));
      await shot(page, vp.name, "02-after-removal-and-reload.png", "after the removal and a reload: Last removal, 1 line, with Undo last removal");
      await sectionAgain.getByRole("button", { name: "Undo last removal", exact: true }).click(); await page.waitForTimeout(900);
      const restored = await worksheet(page);
      note("undo-puts-the-line-back-in-its-original-place", JSON.stringify(restored), JSON.stringify(restored.lines) === JSON.stringify(before.lines) && restored.lastRemoval === 0);
      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 600)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `E-06 red run failed as expected: ${evidence.failure}` : "E-06 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`E-06 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
