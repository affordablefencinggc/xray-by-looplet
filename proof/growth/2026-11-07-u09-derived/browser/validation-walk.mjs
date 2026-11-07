// U-09: every form below refuses a bad entry in words, beside the control that was pressed, and keeps what was typed.
// Five areas, each in a fresh profile at desktop 1280x800 and tablet 834x1112, headless, real pointer and keyboard events (the pointer-lock guard is in boot()):
//   known-distance  Takeoff > Measure > Calibration > Known distance
//   preliminaries   Estimate > Preliminaries and site allowances
//   cost-control    Estimate > Variations and cost to complete (needs a sealed quote)
//   architect       Design > Architectural workspace > inspector number fields
//   settings        Settings > Price sheets, plus two forms that were already good (Settings > Framing, the typed-rate form) as controls
//   node validation-walk.mjs <base url> [--only=area] [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8124/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `validation-walk-red${tag ? "-" + tag : ""}.json` : "validation-walk.json");
const fixtures = { aud: "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv" };
const evidence = makeEvidence({ schema: "xray.u09.validation-walk/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures,
  sourcePaths: ["src/studio/CalibrationPanel.tsx", "src/studio/formChecks.ts", "src/studio/FormProblems.tsx", "src/studio/pricing/PreliminariesSection.tsx", "src/studio/pricing/CostControlSection.tsx",
    "src/studio/SettingsRail.tsx", "src/studio/architect/designProblems.ts", "src/studio/architect/ArchitectInspector.tsx", "src/studio/architect/ArchitectWorkspace.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic validation source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';

/** Real keystrokes: click the box, select what is in it, type over it (or delete it). */
async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A");
  if (text === "") await page.keyboard.press("Delete"); else await page.keyboard.type(text, { delay: 8 });
}
const visibleInViewport = async (page, locator) => { const b = await locator.boundingBox(); const vh = page.viewportSize().height; return !!b && b.y >= 0 && b.y + b.height <= vh; };
const bodyText = (page) => page.evaluate(() => document.body.innerText);
/** What a message box says. When it is missing, say what the page's own alerts and status lines read instead, so a red run shows what the old build told the person. */
const speak = async (locator) => {
  const text = await locator.innerText({ timeout: 4000 }).catch(() => null);
  if (text !== null) return clean(text).replace(/\s+/g, " ");
  const others = (await locator.page().locator('[role="alert"], [role="status"], .calibration-field-error, .arch-error').allInnerTexts()).map((t) => clean(t).replace(/\s+/g, " ").trim()).filter(Boolean);
  return `(no message here; the page's alerts and status lines read: ${others.join(" || ").slice(0, 900) || "nothing"})`;
};
const RAW = /expected number|received NaN|Invalid (input|string)|must match pattern|"origin"|too_small|too_big|\[ \{/;

/** Estimate with one priced line (the same synthetic AUD price sheet the E-14 and E-15 proofs use). Returns the Project price books section. */
async function pricedWorksheet(page) {
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  const section = page.locator('section[aria-label="Project price books"]'); await section.waitFor();
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixtures.aud)); await page.waitForTimeout(600);
  await section.getByLabel("Price book name", { exact: true }).fill("QA AUD rates");
  await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await section.getByLabel("Currency code", { exact: true }).fill("AUD");
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill("2026-10-27");
  await section.getByLabel("Source reference", { exact: true }).fill("Synthetic U-09 walk");
  await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
  await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
  await section.getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(300);
  const card = section.locator("article", { hasText: "QA AUD rates" });
  await card.getByText(/^Browse 1 rates/).click();
  await card.getByRole("button", { name: "Use rate" }).first().click(); await page.waitForTimeout(400);
  await section.getByLabel("Quantity (ea)", { exact: true }).fill("10");
  await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(800);
  await section.getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(500);
  return section;
}

const areas = {
  "known-distance": async ({ page, vp, note }) => {
    await openDrawing(page, "known-distance.svg", "image/svg+xml", Buffer.from(SVG), 3000);
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(1200);
    const box = page.getByLabel("Known distance"), pick = page.getByRole("button", { name: "Pick two points", exact: true }), problem = page.locator("#calibration-distance-problem");
    const cases = [
      ["abc", '"abc" is not a number. Type the length as digits, for example 5.4.'],
      ["-3", '"-3" is below zero. Type the length as a positive number, for example 5.4.'],
      ["0", '"0" is not a distance. Type a length greater than zero, for example 5.4.'],
      ["5,4", '"5,4" has a comma. Use a point for decimals, for example 5.4, and no commas for thousands.'],
      ["5 m", '"5 m" includes a unit. Type only the number and choose the unit in the Unit box.'],
      ["99999999999", "99999999999 m is more than the 1,000,000 m limit. Check the number and the unit."],
    ];
    for (const [text, sentence] of cases) {
      await typeInto(page, box, text); await page.waitForTimeout(150);
      const said = await speak(problem);
      note(`known-distance-${text.replace(/\W+/g, "_")}-is-named`, `typed ${JSON.stringify(text)}; the screen says: ${said}`, said === sentence);
      note(`known-distance-${text.replace(/\W+/g, "_")}-is-announced-and-kept`, `role=${await problem.getAttribute("role")}, aria-invalid=${await box.getAttribute("aria-invalid")}, box still reads ${JSON.stringify(await box.inputValue())}, Pick two points disabled=${await pick.isDisabled()}`,
        (await problem.getAttribute("role")) === "alert" && (await box.getAttribute("aria-invalid")) === "true" && (await box.inputValue()) === text && (await pick.isDisabled()) && (await box.getAttribute("aria-describedby")) === "calibration-distance-problem");
    }
    await typeInto(page, box, "abc"); await problem.scrollIntoViewIfNeeded(); await shot(page, vp.name, "01-known-distance-abc.png", 'Known distance "abc": named under the box, the button disabled');
    await typeInto(page, box, "5.4"); await page.waitForTimeout(150);
    note("known-distance-a-valid-number-clears-it", `after typing 5.4: messages=${await problem.count()}, Pick two points disabled=${await pick.isDisabled()}`, (await problem.count()) === 0 && !(await pick.isDisabled()) && (await box.getAttribute("aria-invalid")) === "false");
  },

  "preliminaries": async ({ page, vp, note }) => {
    const section = await pricedWorksheet(page);
    const prel = section.locator('[aria-label="Preliminaries and site allowances"]'), problems = prel.locator("#preliminary-problems");
    await prel.scrollIntoViewIfNeeded();
    await typeInto(page, prel.getByLabel("Preliminary label"), "Site shed");
    await typeInto(page, prel.getByLabel("Preliminary currency"), "AUD");
    await prel.getByLabel("Preliminary tax basis").selectOption("exclusive"); // DERIVED: the blank form no longer preselects Tax excluded (commit 9abca7a11), so the person chooses it first
    await typeInto(page, prel.getByLabel("Preliminary tax percent"), "abc");
    await typeInto(page, prel.getByLabel("Preliminary amount"), "12x");
    await typeInto(page, prel.getByLabel("Preliminary source"), "Quote 1");
    await prel.getByLabel("Not already in measured rates").check();
    const add = prel.getByRole("button", { name: "Add preliminary" });
    await add.click(); await page.waitForTimeout(400);
    const said = await speak(problems);
    note("preliminaries-names-both-bad-fields", `the screen says: ${said}`, said.includes('Tax % "abc" is not a number. Type digits only, for example 10.') && said.includes('Amount "12x" includes letters or a symbol. Type only the number, for example 450.00.') && said.startsWith("Not added. What you typed is still here."));
    note("preliminaries-shows-no-schema-text", "no 'expected number, received NaN', pattern or Invalid input text on the screen", !RAW.test(clean(await bodyText(page))));
    note("preliminaries-keeps-what-was-typed", `amount=${await prel.getByLabel("Preliminary amount").inputValue()} tax=${await prel.getByLabel("Preliminary tax percent").inputValue()} item=${await prel.getByLabel("Preliminary label").inputValue()}; aria-invalid on both boxes`,
      (await prel.getByLabel("Preliminary amount").inputValue()) === "12x" && (await prel.getByLabel("Preliminary tax percent").inputValue()) === "abc" && (await prel.getByLabel("Preliminary label").inputValue()) === "Site shed"
      && (await prel.getByLabel("Preliminary amount").getAttribute("aria-invalid")) === "true" && (await prel.getByLabel("Preliminary tax percent").getAttribute("aria-invalid")) === "true");
    note("preliminaries-message-is-on-screen-under-the-button", "the message box is inside the viewport", await visibleInViewport(page, problems));
    await shot(page, vp.name, "02-preliminaries-two-problems.png", "Preliminaries: two bad entries named, everything typed kept");
    await typeInto(page, prel.getByLabel("Preliminary tax percent"), "10");
    note("preliminaries-typing-again-clears-the-message", `messages after typing: ${await problems.count()}`, (await problems.count()) === 0);
    await typeInto(page, prel.getByLabel("Preliminary amount"), "$1,200.50"); await add.click(); await page.waitForTimeout(300);
    const signSaid = await speak(problems);
    note("preliminaries-names-a-currency-sign-and-comma", signSaid, signSaid.includes('Amount "$1,200.50" has a currency sign or a comma. Type digits and a point only, for example 450.00.'));
    await typeInto(page, prel.getByLabel("Preliminary amount"), "1200.50"); await add.click(); await page.waitForTimeout(900);
    const card = prel.locator('[data-preliminary="Site shed"]');
    note("preliminaries-a-corrected-entry-is-added", `card reads: ${clean(await card.innerText().catch(() => "(no card)")).split("\n")[0]}`, (await card.count()) === 1 && clean(await card.innerText()).includes("Site shed: AUD 1200.50"));
    // The time-related kind: weekly rate and weeks are each named.
    await prel.getByLabel("Preliminary kind").selectOption("time-related");
    await typeInto(page, prel.getByLabel("Preliminary label"), "Scaffold hire"); await typeInto(page, prel.getByLabel("Preliminary currency"), "AUD");
    await prel.getByLabel("Preliminary tax basis").selectOption("exclusive"); // DERIVED: the form is blank again after an add (commit 9abca7a11), so the tax basis is chosen again
    await typeInto(page, prel.getByLabel("Preliminary tax percent"), "10"); await typeInto(page, prel.getByLabel("Preliminary source"), "Quote 2");
    await typeInto(page, prel.getByLabel("Preliminary weekly rate"), "450 pw"); await typeInto(page, prel.getByLabel("Preliminary weeks"), "6.555");
    await prel.getByLabel("Not already in measured rates").check(); await add.click(); await page.waitForTimeout(300);
    const timeSaid = await speak(problems);
    note("preliminaries-names-weekly-rate-and-weeks", timeSaid, timeSaid.includes('Weekly rate "450 pw" includes letters or a symbol.') && timeSaid.includes('Weeks "6.555" has more than two decimal places. Type weeks to two places at most, for example 2.25.'));
  },

  "cost-control": async ({ page, vp, note }) => {
    const section = await pricedWorksheet(page);
    await section.getByText("Prepare a draft quote PDF").click(); await page.waitForTimeout(250);
    await section.getByLabel("Quote from", { exact: true }).fill("QA Fencing Co"); await section.getByLabel("Quote customer", { exact: true }).fill("QA synthetic customer");
    await section.getByLabel("Quote reference", { exact: true }).fill("Q-U09-1"); await section.getByLabel("Quote site address", { exact: true }).fill("Synthetic site, QA");
    await section.getByRole("button", { name: "Review quote for issue" }).click(); await page.waitForTimeout(700);
    const review = section.locator('[aria-label="Quote issue review"]');
    await review.getByLabel("Approved by", { exact: true }).fill("QA approver"); await review.getByLabel("Quote exclusions").fill("Site clearing");
    await review.getByRole("button", { name: "Mark quote as issued" }).click(); await page.waitForTimeout(1200);
    const box = section.locator('[aria-label="Variations and cost to complete"]'); await box.scrollIntoViewIfNeeded();
    await typeInto(page, box.getByLabel("Variation label", { exact: true }), "Extra gate"); await typeInto(page, box.getByLabel("Variation reason", { exact: true }), "Client added a second gate");
    await typeInto(page, box.getByLabel("Variation source", { exact: true }), "Synthetic request R-1");
    const amount = box.getByLabel("Variation amount", { exact: true }), propose = box.getByRole("button", { name: "Propose variation" }), problems = box.locator("#variation-problems");
    await typeInto(page, amount, "two hundred"); await propose.click(); await page.waitForTimeout(400);
    const said = await speak(problems); 
    note("variation-amount-is-named", said, said.includes('Variation amount "two hundred" is not a number. Type digits only, for example 450.00.') && !said.includes("cannot be zero"));
    const pb = await propose.boundingBox(), ab = await problems.boundingBox();
    note("variation-message-is-under-the-button-and-on-screen", `button y=${Math.round(pb.y)}, message y=${Math.round(ab.y)} to ${Math.round(ab.y + ab.height)}, viewport height ${vp.height}`, ab.y >= pb.y + pb.height - 2 && ab.y - (pb.y + pb.height) < 120 && (await visibleInViewport(page, problems)));
    note("variation-keeps-what-was-typed", `amount=${await amount.inputValue()}, label=${await box.getByLabel("Variation label", { exact: true }).inputValue()}`, (await amount.inputValue()) === "two hundred" && (await box.getByLabel("Variation label", { exact: true }).inputValue()) === "Extra gate" && (await amount.getAttribute("aria-invalid")) === "true");
    await shot(page, vp.name, "03-variation-refused.png", 'Variation amount "two hundred": named under Propose variation, on screen');
    await typeInto(page, amount, "0.00"); await propose.click(); await page.waitForTimeout(300);
    const zero = await speak(problems); 
    note("variation-zero-says-why", zero, zero.includes('Variation amount "0.00" is zero. A variation changes the price'));
    await typeInto(page, amount, "200.00"); await propose.click(); await page.waitForTimeout(900);
    note("variation-corrected-is-proposed", `section reads: ${clean(await box.innerText()).match(/Extra gate: 200.00 \(proposed\)/)?.[0] ?? "(not found)"}`, /Extra gate: 200\.00 \(proposed\)/.test(clean(await box.innerText())));
    const costAmount = box.getByLabel("Cost amount", { exact: true }), record = box.getByRole("button", { name: "Record cost" }), costProblems = box.locator("#cost-problems");
    await typeInto(page, box.getByLabel("Cost label", { exact: true }), "Posts delivered"); await typeInto(page, box.getByLabel("Cost source", { exact: true }), "Synthetic invoice INV-100");
    await box.getByLabel("Cost date", { exact: true }).fill("2027-01-10"); await typeInto(page, costAmount, "$450"); await record.click(); await page.waitForTimeout(300);
    const costSaid = await speak(costProblems);
    note("cost-amount-is-named-under-record-cost", costSaid, costSaid.includes('Cost amount "$450" has a currency sign or a comma.') && (await visibleInViewport(page, costProblems)));
    await typeInto(page, costAmount, "450.00"); await record.click(); await page.waitForTimeout(900);
    note("cost-corrected-is-recorded", `${clean(await box.innerText()).match(/Posts delivered: 450.00/)?.[0] ?? "(not found)"}`, /Posts delivered: 450\.00/.test(clean(await box.innerText())));
  },

  "architect": async ({ page, vp, note }) => {
    await openDesignWorkspace(page);
    const ceiling = page.locator("label.arch-field:visible", { hasText: "Default ceiling height mm" }).locator("input");
    await typeInto(page, ceiling, "-5"); await page.keyboard.press("Tab"); await page.waitForTimeout(500);
    const problem = page.locator(".arch-field-problem");
    const said = await speak(problem.first());
    note("ceiling-height-is-named-under-the-field", said, said === "Level Ground default ceiling height must be greater than 0 mm. The design was not changed. What you typed is still in the box.");
    note("no-schema-dump-anywhere-on-the-screen", "no JSON issue text, 'too_small', 'origin' or 'expected number' in the page", !RAW.test(clean(await bodyText(page))));
    note("the-box-keeps-what-was-typed-and-is-marked", `box reads ${JSON.stringify(await ceiling.inputValue())}, aria-invalid=${await ceiling.getAttribute("aria-invalid")}`, (await ceiling.inputValue()) === "-5" && (await ceiling.getAttribute("aria-invalid")) === "true");
    note("the-message-is-on-screen-beside-the-field", "the message is inside the viewport", await visibleInViewport(page, problem.first()));
    await shot(page, vp.name, "04-architect-ceiling-height.png", "Design settings: ceiling height -5 refused, named under the box");
    await typeInto(page, ceiling, "2800"); await page.keyboard.press("Tab"); await page.waitForTimeout(500);
    note("a-corrected-height-is-saved-and-the-message-goes", `messages=${await problem.count()}, box=${await ceiling.inputValue()}`, (await problem.count()) === 0 && (await ceiling.inputValue()) === "2800");
    // A wall: select it from the design objects list, then refuse a height of 0 and a value over a million.
    await page.locator("details.arch-design-tree > summary").click();
    await page.locator("details.arch-design-tree button[aria-pressed]").first().click(); await page.waitForTimeout(400);
    const wallName = clean(await page.locator("aside.arch-inspector header h2").innerText());
    const wallHeight = page.locator("label.arch-field:visible", { hasText: "Wall height mm" }).locator("input");
    await typeInto(page, wallHeight, "0"); await page.keyboard.press("Tab"); await page.waitForTimeout(500);
    const wallSaid = await speak(problem.first());
    note("wall-height-zero-is-named", `${wallName}: ${wallSaid}`, wallSaid === `${wallName} height must be greater than 0 mm. The design was not changed. What you typed is still in the box.`);
    await typeInto(page, wallHeight, "99999999"); await page.keyboard.press("Tab"); await page.waitForTimeout(500);
    const bigSaid = await speak(problem.first());
    note("wall-height-over-the-limit-is-named", bigSaid, bigSaid.startsWith(`${wallName} height must be 1,000,000 mm or less.`) && !RAW.test(clean(await bodyText(page))));
    await shot(page, vp.name, "05-architect-wall-height.png", "Wall inspector: height 99999999 refused, named under the box");
  },

  "settings": async ({ page, vp, note }) => {
    await page.getByRole("button", { name: "Settings", exact: true }).first().click(); await page.waitForTimeout(700);
    const aside = page.locator("aside").filter({ has: page.getByRole("button", { name: "Price sheets", exact: true }) }).first();
    await aside.getByRole("button", { name: "Price sheets", exact: true }).click(); await page.waitForTimeout(400);
    const addRate = page.getByRole("button", { name: "Add rate", exact: true });
    for (let i = 0; i < 3; i++) await addRate.click();
    const field = (kind, n) => page.getByLabel(`${kind} ${n}`, { exact: true });
    await typeInto(page, field("Description", 1), "Treated pine post"); await typeInto(page, field("Rate", 1), "12.5");
    await typeInto(page, field("Description", 2), "Rail"); await typeInto(page, field("Unit", 2), "m"); await typeInto(page, field("Rate", 2), "-5");
    await typeInto(page, field("Description", 3), "Gate");
    const save = page.getByRole("button", { name: "Save price sheet", exact: true }), problems = page.locator("#price-sheet-problems");
    await save.click(); await page.waitForTimeout(400);
    const said = await speak(problems);
    note("price-sheet-names-each-bad-line", said, said.includes('Line 2 (Rail): the rate "-5" is below zero. Type 0 or more.') && said.includes("Line 3 (Gate): the rate is empty. Type the price for one unit, for example 12.50.") && !said.includes("Line 1"));
    note("price-sheet-marks-the-bad-boxes-and-keeps-everything", `rate 2 invalid=${await field("Rate", 2).getAttribute("aria-invalid")}, rate 3 invalid=${await field("Rate", 3).getAttribute("aria-invalid")}, rate 1 invalid=${await field("Rate", 1).getAttribute("aria-invalid")}, rate 2 reads ${await field("Rate", 2).inputValue()}`,
      (await field("Rate", 2).getAttribute("aria-invalid")) === "true" && (await field("Rate", 3).getAttribute("aria-invalid")) === "true" && (await field("Rate", 1).getAttribute("aria-invalid")) === null && (await field("Rate", 2).inputValue()) === "-5" && (await field("Description", 1).inputValue()) === "Treated pine post");
    note("price-sheet-message-is-on-screen", "the message box is inside the viewport", await visibleInViewport(page, problems));
    await shot(page, vp.name, "06-settings-price-sheet.png", "Settings > Price sheets: line 2 and line 3 named, everything typed kept");
    await typeInto(page, field("Rate", 2), "8"); await typeInto(page, field("Rate", 3), "250");
    note("price-sheet-typing-clears-the-message", `messages=${await problems.count()}`, (await problems.count()) === 0);
    await save.click(); await page.waitForTimeout(500);
    note("price-sheet-corrected-saves", `status: ${clean(await page.locator('[role="status"]').last().innerText())}`, (await page.locator('[role="status"]').allInnerTexts()).some((t) => /Project reference rates saved on this device\./.test(t)));
    // Controls: forms that were already good keep working.
    await aside.getByRole("button", { name: "Framing", exact: true }).click(); await page.waitForTimeout(400);
    const framing = page.getByLabel("Wall height (m)");
    await typeInto(page, framing, "-5"); await page.keyboard.press("Tab"); await page.waitForTimeout(200);
    const framingSaid = clean(await bodyText(page));
    note("control-framing-wall-height-says-its-range", `aria-invalid=${await framing.getAttribute("aria-invalid")}; the page says 'Use a number from 1.8 to 6 m.'`, (await framing.getAttribute("aria-invalid")) === "true" && framingSaid.includes("Use a number from 1.8 to 6 m."));
    await typeInto(page, framing, "2.7");
  },

  "typed-rate-control": async ({ page, vp, note }) => {
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    const form = page.locator('form[aria-label="Price a line with your own rate"]'); await form.waitFor();
    await typeInto(page, form.getByLabel("What is it"), "Walls"); await typeInto(page, form.getByLabel("Unit", { exact: true }), "m"); await typeInto(page, form.getByLabel(/^Your rate for one unit/), "85.50"); await typeInto(page, form.getByLabel("Quantity"), "abc");
    await form.getByRole("button", { name: "Add priced line" }).click(); await page.waitForTimeout(300);
    const said = clean(await form.locator("[data-typed-rate-problem]").innerText());
    note("control-typed-rate-names-the-quantity", said, said === "The quantity must be a plain number such as 22.13 (up to 6 decimal places).");
    note("control-typed-rate-keeps-what-was-typed", `quantity=${await form.getByLabel("Quantity").inputValue()}, what=${await form.getByLabel("What is it").inputValue()}`, (await form.getByLabel("Quantity").inputValue()) === "abc" && (await form.getByLabel("What is it").inputValue()) === "Walls");
  },
};

let browser = null, failure = null;
const redFailures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    for (const [name, run] of Object.entries(areas)) {
      if (only && only !== name) continue;
      const errors = [], walk = { name: vp.name, viewport: vp, model: name, steps: [] }; evidence.runs.push(walk);
      const note = (id, text, pass = true) => { walk.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${name}: ${id}: ${clean(text)}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      // A red run keeps going to the next size after a failed check, so the run shows the break at both viewports.
      try { await run({ page, vp, note }); } catch (error) { if (!red) throw error; redFailures.push(clean(error.message)); }
      await context.close();
      if (errors.length && !red) throw Error(`${vp.name}: ${name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
if (red && redFailures.length && !failure) failure = Error(redFailures.join(" || "));
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Validation walk red run failed as expected: ${evidence.failure}` : "Validation walk red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Validation walk PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
