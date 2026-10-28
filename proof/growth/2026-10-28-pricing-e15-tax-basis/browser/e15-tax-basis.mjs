// E-15 Chrome QA finding (2026-10-28): the blank preliminary form preselected "Tax excluded". Headless Chromium, real clicks and keys, both sizes, fresh profile.
//   1. Estimate: the blank Add a preliminary form shows "Choose tax basis" (value empty), no Tax % field, and Add disabled.
//   2. Every other field typed and the declaration ticked: Add is still disabled until a tax basis is chosen with the keyboard.
//   3. Tax included chosen: Add is enabled; Add lists the item as "tax included"; the form's tax basis is unchosen again for the next item.
//   node e15-tax-basis.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `e15-red${tag ? "-" + tag : ""}.json` : "e15.json");
const evidence = makeEvidence({ schema: "xray.e15.tax-basis/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/PreliminariesSection.tsx", "src/studio/pricing/preliminaries.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
/** Moves a native select to the wanted option with Arrow keys and Enter, as a person using the keyboard does. */
async function chooseByKeyboard(locator, wanted) {
  const options = await locator.evaluate((el) => [...el.options].map((o) => ({ value: o.value, disabled: o.disabled })));
  const enabled = options.filter((o) => !o.disabled).map((o) => o.value);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < options.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(enabled.indexOf(wanted) >= enabled.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
  return locator.inputValue();
}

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
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
      const section = page.locator('[aria-label="Preliminaries and site allowances"]');
      await section.getByRole("heading", { name: "Add a preliminary", exact: true }).scrollIntoViewIfNeeded();
      const basis = section.getByLabel("Preliminary tax basis", { exact: true }), add = section.getByRole("button", { name: "Add preliminary", exact: true });
      const shown = await basis.evaluate((el) => el.options[el.selectedIndex]?.textContent?.trim() ?? "");
      note("blank-form-has-no-tax-basis-chosen", `value ${JSON.stringify(await basis.inputValue())}, shows ${JSON.stringify(shown)}, Tax % field ${await section.getByLabel("Preliminary tax percent", { exact: true }).count()}, Add disabled ${await add.isDisabled()}`,
        (await basis.inputValue()) === "" && shown === "Choose tax basis" && (await section.getByLabel("Preliminary tax percent", { exact: true }).count()) === 0 && (await add.isDisabled()));
      await basis.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-blank-form-choose-tax-basis.png", "the blank Add a preliminary form: the tax basis reads Choose tax basis and Add is disabled");

      await typeText(section.getByLabel("Preliminary label", { exact: true }), "Site establishment");
      await typeText(section.getByLabel("Preliminary currency", { exact: true }), "AUD");
      await typeText(section.getByLabel("Preliminary amount", { exact: true }), "500");
      await typeText(section.getByLabel("Preliminary source", { exact: true }), "Synthetic QA estimate");
      await section.getByLabel("Not already in measured rates", { exact: true }).check();
      note("everything-else-typed-add-still-disabled", `tax basis ${JSON.stringify(await basis.inputValue())}, Add disabled ${await add.isDisabled()}`, (await basis.inputValue()) === "" && (await add.isDisabled()));
      const chosen = await chooseByKeyboard(basis, "inclusive");
      note("tax-included-chosen-by-keyboard-enables-add", `chosen ${chosen}, Add disabled ${await add.isDisabled()}`, chosen === "inclusive" && !(await add.isDisabled()));
      await add.click();
      const card = section.locator('[data-preliminary="Site establishment"]');
      await card.waitFor({ timeout: 15000 });
      const cardText = clean(await card.innerText()).replace(/\s+/g, " ");
      note("the-item-is-listed-as-tax-included", cardText, /Site establishment: AUD 500\.00/.test(cardText) && /tax included/.test(cardText));
      note("the-next-item-starts-unchosen-again", `tax basis ${JSON.stringify(await basis.inputValue())}`, (await basis.inputValue()) === "");
      await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "02-item-added-tax-included.png", "the item added as tax included; the form below is blank again with Choose tax basis");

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
if (red) { console.log(failure ? `E-15 red run failed as expected: ${evidence.failure}` : "E-15 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`E-15 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
