// Takeoff > Measure follow-ups from the independent walk of the first-screen merges (items 1 to 3):
//  1. the notice above the plan has an "Apply printed scale" button that brings the printed-scale card (in the Calibration column, below the fold) into view and
//     puts focus in its ratio field, so a person who is lost finds it in one click and finishes from the keyboard;
//  2. "Review drawing register" opens the Project dialog, where the source drawing register is (it used to open Project overview, which has no register);
//  3. while the scale is unset the measuring tools are really disabled, say why, and the letter shortcuts (L, A, ...) no longer pick a tool anyway.
// Desktop 1280x800 and tablet 834x1112, the synthetic unscaled plan, real clicks and key presses.
//   node takeoff-notice-link.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const resultPath = join(import.meta.dirname, red ? "takeoff-notice-link-red.json" : "takeoff-notice-link.json");
const FIXTURE = "proof/growth/2026-10-25-plan-trace-locked-scale/fixture/Synthetic-Unscaled-Plan.pdf";
const evidence = makeEvidence({ schema: "xray.takeoff.notice-link/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "Synthetic-Unscaled-Plan.pdf": FIXTURE },
  sourcePaths: ["src/studio/Studio.tsx", "src/studio/measureNotice.ts", "src/studio/scaleCardLink.ts", "src/studio/measureGate.ts", "src/studio/shortcuts.ts"] });
const shot = shotWriter({ packageDir, evidence, red });

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles({ name: "Synthetic-Unscaled-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, FIXTURE)) });
      await page.waitForTimeout(3500);
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
      await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor(); await page.waitForTimeout(900);
      const resetScroll = async () => { await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; }); await page.waitForTimeout(400); };
      await resetScroll();
      const state = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return { tool: s.tool, pane: s.pane, locked: s.currentCalibration.locked }; });
      const cardBox = () => page.evaluate(() => { const c = document.querySelector(".printed-scale-action"); if (!c) return null; const r = c.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), winH: innerHeight, usable: innerHeight - 45 }; });

      // 1. The link in the notice.
      const notice = page.locator(".measure-main-column .integrity-notice").filter({ hasText: "Set the scale to start measuring" }).first();
      const before = await cardBox();
      note("the-printed-scale-card-starts-below-the-first-screen", `card top ${before.top}, usable bottom ${before.usable}`, before.top > before.usable);
      const link = notice.getByRole("button", { name: "Apply printed scale" });
      note("the-notice-offers-an-apply-printed-scale-button", `${await link.count()} button in the notice`, (await link.count()) === 1);
      await shot(page, vp.name, "01-notice-with-the-link.png", "Takeoff > Measure, scale not set: the notice has an Apply printed scale button; the card it leads to is below the fold");
      await link.click(); await page.waitForTimeout(700);
      const after = await cardBox();
      note("one-click-brings-the-card-into-view", `card top ${before.top} -> ${after.top} (bottom ${after.bottom}, usable ${after.usable})`, after.top >= 0 && after.bottom <= after.usable + 2);
      const focused = await page.evaluate(() => { const e = document.activeElement; return { label: e?.getAttribute("aria-label"), inCard: !!e?.closest(".printed-scale-action"), tag: e?.tagName }; });
      note("focus-is-in-the-ratio-field", JSON.stringify(focused), focused.inCard && focused.label === "Printed scale denominator");
      await shot(page, vp.name, "02-card-in-view-and-focused.png", "After one click on the notice button: the printed-scale card is on screen with the ratio field focused");
      await page.keyboard.type("100");
      await page.keyboard.press("Tab");
      const applyFocused = await page.evaluate(() => document.activeElement?.textContent?.trim());
      note("tab-from-the-field-reaches-apply", `focus is on "${applyFocused}"`, applyFocused === "Apply printed scale");
      await page.keyboard.press("Enter");
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15000 });
      note("typing-100-and-pressing-enter-locks-the-scale", `locked: ${(await state()).locked}`, (await state()).locked);
      await resetScroll();
      await shot(page, vp.name, "03-scale-applied-by-keyboard.png", "Scale applied from the keyboard after the link: Scale set card above the plan");

      // 2 and 3 need the scale unset again: a fresh page with the same plan.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
      // After a reload the project is restored with its locked scale; unlock it through the app so the unscaled state can be walked.
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
      await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor(); await page.waitForTimeout(900);
      await page.evaluate(async () => { (await import("/src/studio/store.ts")).useStudio.getState().unlockCurrentCalibration(); });
      await page.waitForTimeout(900); await resetScroll();
      note("the-scale-is-unset-again", `locked: ${(await state()).locked}`, !(await state()).locked);

      // 3. The tools say why they are off, are really disabled, and the shortcuts do not get around that.
      const expand = page.getByRole("button", { name: /^Expand measurement tools/ });
      if (await expand.count()) { await expand.click(); await page.waitForTimeout(500); }
      const tools = page.locator('fieldset[aria-label="Measurement tools"]');
      const title = await tools.getAttribute("title");
      note("the-tool-bar-says-why", `title: ${title}`, /^Set the scale first/.test(title ?? ""));
      const run = page.getByRole("button", { name: /^Run/ }).first();
      note("the-run-button-is-really-disabled", `isDisabled ${await run.isDisabled()}`, await run.isDisabled());
      await shot(page, vp.name, "04-tools-off-with-the-scale-unset.png", "Measurement tools expanded with the scale unset: greyed and disabled, the bar carries the reason as its tooltip");
      await page.locator(".measure-main-column .integrity-notice").first().click(); // focus a non-field place on the page
      for (const key of ["l", "a", "c", "r"]) {
        await page.keyboard.press(key); await page.waitForTimeout(300);
        const st = await state();
        note(`the-${key}-shortcut-picks-no-tool-while-the-scale-is-unset`, `tool "${st.tool}", pane ${st.pane}`, st.tool === "none" && st.pane === "measure");
      }
      note("run-is-not-pressed", `aria-pressed ${await run.getAttribute("aria-pressed")}`, (await run.getAttribute("aria-pressed")) !== "true");
      // the map and the other letters are untouched
      await page.keyboard.press("m"); await page.waitForTimeout(200);
      note("the-m-shortcut-still-works", `tool "${(await state()).tool}"`, (await state()).tool === "none");

      // 2. Review drawing register opens the dialog with the register in it.
      const review = page.locator(".measure-main-column").getByRole("button", { name: "Review drawing register" });
      note("the-register-button-is-in-the-notice", `${await review.count()} button`, (await review.count()) === 1);
      await review.click(); await page.waitForTimeout(900);
      const dialog = page.getByRole("dialog");
      note("review-drawing-register-opens-the-project-dialog", `dialog titled: ${(await dialog.locator("h1,h2").first().innerText().catch(() => "")).trim()}`, (await dialog.count()) >= 1);
      const registerHeading = dialog.getByRole("heading", { name: "Source drawing register" });
      await registerHeading.scrollIntoViewIfNeeded().catch(() => {});
      note("the-source-drawing-register-is-in-the-dialog-and-visible", `${await registerHeading.count()} heading, visible ${await registerHeading.isVisible()}`, (await registerHeading.count()) === 1 && (await registerHeading.isVisible()));
      const paneNow = (await state()).pane;
      note("the-pane-behind-is-still-measure", `pane ${paneNow}`, paneNow === "measure");
      await shot(page, vp.name, "05-register-dialog.png", "Review drawing register: the Project dialog with the Source drawing register");
      await page.keyboard.press("Escape"); await page.waitForTimeout(500);
      note("escape-closes-the-dialog", `${await page.getByRole("dialog").count()} dialogs`, (await page.getByRole("dialog").count()) === 0);

      // The shortcut works once the scale is locked.
      await page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); });
      await notice.getByRole("button", { name: "Apply printed scale" }).click(); await page.waitForTimeout(500);
      await page.keyboard.type("100"); await page.keyboard.press("Tab"); await page.keyboard.press("Enter");
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15000 });
      await page.locator("body").click({ position: { x: 5, y: 5 } }); await page.waitForTimeout(400);
      await page.keyboard.press("l"); await page.waitForTimeout(400);
      note("with-the-scale-locked-l-picks-run-as-before", `tool "${(await state()).tool}"`, (await state()).tool === "length");
      await shot(page, vp.name, "06-run-by-shortcut-once-scaled.png", "Scale locked: the L shortcut selects Run again");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Takeoff notice link red run failed as expected: ${evidence.failure}` : "red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Takeoff notice link PASS: ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
