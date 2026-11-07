// B-03 look-only run at phone and small-tablet sizes (look only: no save, no create, no confirm; Create copy and Create project are never pressed).
//   node b03-look-phone.mjs <base url> <output folder outside the repository> [--sizes=390x844,820x1180]
// For each size: open the Project library, press Duplicate on the open project (opens the Save a copy review, a read-only step), then
//   1. scroll the review into view and capture it;
//   2. capture the library row of the open project and MEASURE it (width of the name/id column, the action buttons, whether each is inside the dialog);
//   3. check no horizontal page scroll inside the dialog.
// It writes <output>/look-phone.json and one png per step. The number it prints for the name column is what the layout observation in README.md cites.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { newContext, openPage } from "../../2026-11-05-b13-indexeddb-full/browser/lib.mjs";

const baseUrl = process.argv[2] || "http://127.0.0.1:8124/";
const out = process.argv[3];
if (!out) { console.error("usage: node b03-look-phone.mjs <base url> <output folder> [--sizes=390x844,820x1180]"); process.exit(2); }
const sizesArg = (process.argv.find((a) => a.startsWith("--sizes=")) || "--sizes=390x844,820x1180").slice(8);
const sizes = sizesArg.split(",").map((s) => { const [width, height] = s.split("x").map(Number); return { name: `${width}x${height}`, width, height }; });

const browser = await chromium.launch({ headless: true });
const results = [];
for (const vp of sizes) {
  const dir = join(out, vp.name); mkdirSync(dir, { recursive: true });
  const ctx = await newContext(browser, vp);
  const page = await openPage(ctx, baseUrl, { name: vp.name });
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.waitForSelector(".project-library");
  const rowLi = page.locator("ul.project-library-list > li").first();
  await rowLi.getByRole("button", { name: "Duplicate", exact: true }).click();
  const review = page.locator('section[aria-label="Save a copy"]');
  await review.waitFor();
  await review.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(dir, "01-save-a-copy-review.png") });
  await rowLi.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(dir, "02-library-row.png") });
  const measure = await page.evaluate(() => {
    const li = document.querySelector("ul.project-library-list > li");
    const dialog = li.closest('[role="dialog"]') || document.querySelector(".project-library").parentElement;
    const box = (e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    const dr = dialog.getBoundingClientRect();
    const nameCol = li.firstElementChild;
    const buttons = [...li.querySelectorAll("button")].map((b) => ({ text: b.textContent.trim(), ...box(b) }));
    const review = document.querySelector('section[aria-label="Save a copy"]');
    return {
      dialog: box(dialog), li: box(li), nameColumn: box(nameCol), nameColumnText: nameCol.innerText.replace(/\s+/g, " ").slice(0, 120),
      buttons, buttonsInsideDialog: buttons.every((b) => b.x >= Math.floor(dr.x) && b.x + b.w <= Math.ceil(dr.right)),
      horizontalOverflowInDialog: dialog.scrollWidth > dialog.clientWidth + 1,
      reviewFits: review ? box(review).x >= Math.floor(dr.x) && box(review).x + box(review).w <= Math.ceil(dr.right) : null,
      reviewButtons: review ? [...review.querySelectorAll("button")].map((b) => ({ text: b.textContent.trim(), ...box(b) })) : [],
    };
  });
  results.push({ size: vp.name, ...measure, browserErrors: ctx.errors });
  console.log(vp.name, "name column", measure.nameColumn.w + "px wide", "li", measure.li.w + "px", "buttons inside dialog", measure.buttonsInsideDialog, "horizontal overflow", measure.horizontalOverflowInDialog, "review fits", measure.reviewFits);
  await ctx.context.close();
}
await browser.close();
writeFileSync(join(out, "look-phone.json"), JSON.stringify({ schema: "xray.b03.look-phone/v1", baseUrl, sizes: results }, null, 2));
console.log("wrote", join(out, "look-phone.json"));
