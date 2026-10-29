// E-06 (third slice): more than the last price-book removal can be undone, and a removal can archive the book it emptied.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile, real clicks and key presses throughout.
// Estimate > Price a line with your own rate: "Synthetic post" 3, "Synthetic rail" 4, "Synthetic post" 5 (two typed-rate books).
// 1. Remove the Synthetic rail book with "Archive the book after removing": its line goes and the book is archived.
// 2. Remove the Synthetic post book keeping the quantity-5 line: the archive option is refused with its reason; 1 line goes.
// The history lists both removals, newest first, and is kept after a reload. Undo last removal twice: first the post line comes back,
// then the rail line in its original place with its book active again; the worksheet is exactly as it started.
//   node e06-history.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `e06-history-red${tag ? "-" + tag : ""}.json` : "e06-history.json");
const evidence = makeEvidence({ schema: "xray.e06.removal-history/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/priceBookApply.ts", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/RemovePriceBookSection.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered`);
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
/** The saved library: worksheet line ids and quantities, each book's archived flag by name, and the removal history size. */
const library = (page) => page.evaluate(() => {
  for (const [k, v] of Object.entries(localStorage)) if (k.startsWith("xray:price-books:v1:")) {
    const l = JSON.parse(v);
    return { lines: l.worksheet.map((w) => [w.id, w.quantity]), archived: Object.fromEntries(l.books.map((b) => [b.name, b.archived])), history: (l.removals ?? []).length + (l.lastRemoval ? 1 : 0) };
  }
  return null;
});
const removalSection = (page) => page.locator('[aria-label="Remove a price book from the priced lines"]');
async function previewRemoval(page, bookText) {
  const section = removalSection(page); await section.scrollIntoViewIfNeeded();
  const select = section.getByLabel("Price book to remove", { exact: true });
  await chooseByKeyboard(select, await select.evaluate((el, t) => [...el.options].find((o) => o.text.includes(t))?.value ?? "", bookText));
  await section.getByRole("button", { name: "Preview removal", exact: true }).click(); await page.waitForTimeout(500);
  return section;
}
const POST = "Typed rate: Synthetic post (each)", RAIL = "Typed rate: Synthetic rail (each)";
/** The price-book library as the estimator sees it: the active books, then the books under Show archived. Returns to the priced worksheet. */
async function libraryBooks(page, shotName = null, vpName = "") {
  const views = page.getByRole("group", { name: "Price book views" });
  await views.getByRole("button", { name: /^Library \(/ }).click(); await page.waitForTimeout(400);
  const names = () => page.locator("article.price-book-card > h3").evaluateAll((els) => els.map((e) => e.textContent.trim()));
  const active = await names();
  await page.getByRole("button", { name: "Show archived" }).click(); await page.waitForTimeout(300);
  const archived = await names();
  if (shotName) { await page.getByRole("button", { name: "Show active" }).scrollIntoViewIfNeeded(); await shot(page, vpName, shotName, "the price-book library with Show archived pressed"); }
  await page.getByRole("button", { name: "Show active" }).click(); await page.waitForTimeout(200);
  await views.getByRole("button", { name: /^Priced worksheet \(/ }).click(); await page.waitForTimeout(500);
  return { active, archived };
}
const historyItems = (page) => removalSection(page).locator("[data-removal-history] li").evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, " ").trim()));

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
      const start = await library(page);
      note("setup-three-priced-lines-from-two-books", JSON.stringify(start), start.lines.length === 3 && JSON.stringify(start.lines.map((l) => l[1])) === JSON.stringify(["3", "4", "5"])
        && start.archived[POST] === false && start.archived[RAIL] === false);

      // 1. Remove the rail book and archive it.
      let section = await previewRemoval(page, "Synthetic rail");
      const archiveBox = section.getByRole("checkbox", { name: "Archive the book after removing" });
      const railNote = clean(await section.locator("[data-archive-note]").innerText());
      note("the-archive-option-is-offered-when-nothing-else-uses-the-book", `enabled ${await archiveBox.isEnabled()} | ${railNote}`, (await archiveBox.isEnabled()) && railNote.startsWith(`Archiving hides ${RAIL} from rate pickers`));
      await archiveBox.check(); await page.waitForTimeout(200);
      const removeRail = section.getByRole("button", { name: "Remove 1 line and archive", exact: true });
      await removeRail.scrollIntoViewIfNeeded(); await shot(page, vp.name, "01-remove-and-archive-offered.png", "Synthetic rail preview: 1 line, Archive the book after removing ticked, button Remove 1 line and archive");
      await removeRail.click(); await page.waitForTimeout(900);
      const afterRail = await library(page);
      note("the-rail-line-goes-and-its-book-is-archived", JSON.stringify(afterRail), JSON.stringify(afterRail.lines) === JSON.stringify([start.lines[0], start.lines[2]]) && afterRail.archived[RAIL] === true && afterRail.history === 1);
      const shelvedView = await libraryBooks(page, "01b-rail-book-under-show-archived.png", vp.name);
      note("the-library-lists-the-rail-book-under-show-archived", JSON.stringify(shelvedView), JSON.stringify(shelvedView.active) === JSON.stringify([POST]) && JSON.stringify(shelvedView.archived) === JSON.stringify([RAIL]));

      // 2. Remove the post book, keeping the quantity-5 line: archiving is refused with its reason.
      section = await previewRemoval(page, "Synthetic post");
      await section.locator("[data-removal-status]").nth(1).getByRole("checkbox").check(); await page.waitForTimeout(300);
      const postNote = clean(await section.locator("[data-archive-note]").innerText());
      note("archiving-is-refused-while-a-kept-line-uses-the-book", `enabled ${await section.getByRole("checkbox", { name: "Archive the book after removing" }).isEnabled()} | ${postNote}`,
        !(await section.getByRole("checkbox", { name: "Archive the book after removing" }).isEnabled()) && postNote === `1 line you keep still uses ${POST}, so it stays active.`);
      await section.locator("[data-archive-note]").scrollIntoViewIfNeeded(); await shot(page, vp.name, "02-archive-refused-kept-line.png", "Synthetic post preview with the quantity-5 line kept: the archive option is disabled with its reason");
      await section.getByRole("button", { name: "Remove 1 line", exact: true }).click(); await page.waitForTimeout(900);
      const afterPost = await library(page);
      note("one-post-line-goes-the-kept-one-stays", JSON.stringify(afterPost), JSON.stringify(afterPost.lines) === JSON.stringify([start.lines[2]]) && afterPost.archived[POST] === false && afterPost.history === 2);
      let items = await historyItems(page);
      note("the-history-lists-both-removals-newest-first", JSON.stringify(items), items.length === 2 && /^Typed rate: Synthetic post \(each\): 1 line, removed \d{4}-\d{2}-\d{2}\.$/.test(items[0]) && /^Typed rate: Synthetic rail \(each\): 1 line, removed \d{4}-\d{2}-\d{2}; the book was archived\.$/.test(items[1]));

      // 3. Reload, then undo twice.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
      await removalSection(page).locator("[data-removal-history]").scrollIntoViewIfNeeded();
      items = await historyItems(page);
      note("after-a-reload-both-removals-can-still-be-undone", JSON.stringify(items), items.length === 2 && items[0].startsWith(POST) && items[1].startsWith(RAIL));
      await shot(page, vp.name, "03-history-after-reload.png", "after a reload: Removals you can undo, newest first: Synthetic post, then Synthetic rail (archived)");
      await removalSection(page).getByRole("button", { name: "Undo last removal", exact: true }).click(); await page.waitForTimeout(900);
      const undo1 = await library(page);
      items = await historyItems(page);
      note("the-first-undo-brings-back-the-post-line-only", `${JSON.stringify(undo1)} | ${JSON.stringify(items)}`, JSON.stringify(undo1.lines) === JSON.stringify([start.lines[0], start.lines[2]]) && undo1.archived[RAIL] === true
        && items.length === 1 && items[0].startsWith(RAIL));
      await removalSection(page).locator("[data-removal-history]").scrollIntoViewIfNeeded(); await shot(page, vp.name, "04-after-first-undo.png", "after the first undo: the post line is back; the rail removal is still listed and can be undone");
      await removalSection(page).getByRole("button", { name: "Undo last removal", exact: true }).click(); await page.waitForTimeout(900);
      const undo2 = await library(page);
      note("the-second-undo-restores-the-rail-line-in-place", JSON.stringify(undo2), JSON.stringify(undo2.lines) === JSON.stringify(start.lines) && undo2.history === 0
        && (await removalSection(page).locator("[data-removal-history]").count()) === 0);
      await removalSection(page).scrollIntoViewIfNeeded(); await shot(page, vp.name, "05-after-second-undo.png", "after the second undo: all three lines are back in order, no removal left to undo");
      const backView = await libraryBooks(page, "06-library-archived-view-after-undo.png", vp.name);
      note("the-rail-book-is-active-again", `${JSON.stringify(backView)} | saved archived flags ${JSON.stringify(undo2.archived)}`,
        JSON.stringify([...backView.active].sort()) === JSON.stringify([POST, RAIL]) && backView.archived.length === 0 && undo2.archived[RAIL] === false);
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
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
if (red) { console.log(failure ? `E-06 history red run failed as expected: ${evidence.failure}` : "E-06 history red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`E-06 history PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
