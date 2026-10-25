// Owner journey, checker Walk 37 (a builder who has only a PDF plan), items S2, S3 and the reopen part of S7, walked at desktop 1280x800 and tablet 834x1112 with real clicks and key presses:
//  S2. once the plan is open a card says what to do next (see it in 3D, measure, price) with a button for each, above the plan and on the first screen;
//  S3. the header shows the project name as something that can be edited (a project not yet named reads "Untitled project", not "New project") and a save state in words;
//      clicking the name opens the Project dialog with the name editor already open;
//  S7. reopening the app lands on the screen the person was on, not on Drawings.
//   node journey.mjs <base url> [--expect-red] [--tag=<name>]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, repoRootOf, shotWriter, SYNTHETIC_PDF, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `journey-red${tag ? "-" + tag : ""}.json` : "journey.json");
const evidence = makeEvidence({ schema: "xray.owner-journey/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF },
  sourcePaths: ["src/studio/Studio.tsx", "src/studio/NextStepsCard.tsx", "src/studio/nextSteps.ts", "src/studio/lastPane.ts", "src/studio/projectIdentity.ts", "src/studio/ProjectDetails.tsx", "src/studio/workflowNavigation.css"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const openPlan = async (page) => {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, SYNTHETIC_PDF)) });
  await page.waitForTimeout(4000);
};
const box = (locator) => locator.evaluate((el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), text: el.textContent.replace(/\s+/g, " ").trim(), inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; });
const currentTab = (page) => page.locator(".workflow-main-tabs button[aria-current]").first().innerText();
const reloaded = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000); };

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "owner journey: plan open, header, reopen", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      // S3, before anything is open: the header of a project that has not been named.
      const name = page.locator(".project-identity .project-name"), chip = page.locator(".project-identity .save-chip");
      const nameBox = await box(name), chipBox = await box(chip);
      note("an-unnamed-project-reads-untitled-not-new-project", `name button: ${nameBox.text}`, /^Untitled project$/.test(nameBox.text) && !/New project/.test(nameBox.text));
      note("the-name-is-marked-as-editable", `title "${await name.getAttribute("title")}"; has an icon ${await name.locator("svg").count()}`, (await name.getAttribute("title")) === "Rename this project" && (await name.locator("svg").count()) === 1);
      note("the-header-says-saved-in-words", `chip (${chipBox.w}x${chipBox.h}, on screen ${chipBox.inside}): ${chipBox.text}; state ${await chip.getAttribute("data-save-state")}`, chipBox.inside && /^Saved on this device$/.test(chipBox.text) && (await chip.getAttribute("data-save-state")) === "saved");
      await shot(page, vp.name, "01-header-untitled-and-saved.png", "First screen: the project reads Untitled project with a pencil, and the header says Saved on this device");
      await name.click(); await page.waitForTimeout(900);
      const nameField = page.getByRole("dialog").getByLabel("Project name");
      note("clicking-the-name-opens-the-editor-already-open", `editor field count ${await nameField.count()}`, (await nameField.count()) === 1);
      const selection = await nameField.evaluate((el) => [el.selectionStart, el.selectionEnd, el.value.length]);
      note("the-name-is-selected-so-typing-replaces-it", `selection ${selection[0]} to ${selection[1]} of ${selection[2]} characters`, selection[0] === 0 && selection[1] === selection[2] && selection[2] > 0);
      await shot(page, vp.name, "02-name-editor-open-from-the-header.png", "Clicking the project name opens the Project dialog with the name editor already open");
      await nameField.fill("Smith job"); await page.keyboard.press("Enter"); await page.waitForTimeout(900);
      const dialog = page.getByRole("dialog"), closeButton = dialog.getByRole("button", { name: "Close" });
      if (await closeButton.count()) await closeButton.first().click();
      await page.waitForTimeout(600);
      note("the-header-shows-the-new-name-and-still-says-saved", `name "${(await box(name)).text}"; chip "${(await box(chip)).text}"`, (await box(name)).text === "Smith job" && /^Saved on this device$/.test((await box(chip)).text));

      // S2, a plan opens: what next.
      await openPlan(page);
      const card = page.getByTestId("next-steps"), cardBox = await box(card);
      const planBox = await box(page.locator(".sheets-document-preview").first());
      note("a-card-says-what-to-do-next-once-the-plan-is-open", `card (${cardBox.w}x${cardBox.h}, on the first screen ${cardBox.inside}): ${cardBox.text.slice(0, 160)}`, cardBox.inside && /Your drawing is in\. What next\?/.test(cardBox.text));
      note("it-sits-above-the-plan-and-leaves-room-for-it", `card bottom ${cardBox.bottom}; plan top ${planBox.top}; card height ${cardBox.h}`, cardBox.bottom <= planBox.top + 2 && cardBox.h <= 190);
      const buttons = await card.getByRole("button").allInnerTexts();
      note("it-offers-three-buttons", `buttons: ${buttons.join(" | ")}`, ["See it in 3D", "Measure it", "Price it"].every((b) => buttons.includes(b)));
      await shot(page, vp.name, "03-what-next-card-after-the-plan-opens.png", "The plan is open: a card says Your drawing is in, What next, with See it in 3D, Measure it and Price it");
      await card.getByRole("button", { name: "See it in 3D" }).click(); await page.waitForTimeout(1500);
      note("see-it-in-3d-goes-to-visualise", `tab: ${await currentTab(page)}`, /Visualise/.test(await currentTab(page)));
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(900);
      await page.getByTestId("next-steps").getByRole("button", { name: "Measure it" }).click(); await page.waitForTimeout(1200);
      note("measure-it-goes-to-takeoff", `tab: ${await currentTab(page)}`, /Takeoff/.test(await currentTab(page)));
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(900);
      await page.getByTestId("next-steps").getByRole("button", { name: "Price it" }).click(); await page.waitForTimeout(1200);
      note("price-it-goes-to-estimate", `tab: ${await currentTab(page)}`, /Estimate/.test(await currentTab(page)));

      // S7, reopen where the person was.
      await reloaded(page);
      note("after-a-reload-the-app-is-where-the-person-was", `tab: ${await currentTab(page)}`, /Estimate/.test(await currentTab(page)));
      await shot(page, vp.name, "04-reopened-on-estimate.png", "After a reload the app reopens on Estimate, where the work was left, and the project name and save state are still there");
      note("the-project-keeps-its-name-after-the-reload", `name "${(await box(name)).text}"`, (await box(name)).text === "Smith job");
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(1500);
      await reloaded(page);
      note("and-it-follows-the-person-to-another-screen", `tab: ${await currentTab(page)}`, /Takeoff/.test(await currentTab(page)));
      // A damaged remembered value is ignored and the app opens on Drawings, as before.
      await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith("xray:last-pane:v1:")) localStorage.setItem(key, "{damaged"); });
      await reloaded(page);
      note("a-damaged-remembered-screen-is-ignored", `tab: ${await currentTab(page)}`, /Drawings/.test(await currentTab(page)));
      // The card can be hidden and a line brings it back.
      await page.getByTestId("next-steps").getByRole("button", { name: "Hide" }).click(); await page.waitForTimeout(400);
      note("the-card-can-be-hidden", `hidden line ${await page.getByTestId("next-steps-hidden").count()}; card ${await page.getByTestId("next-steps").count()}`, (await page.getByTestId("next-steps-hidden").count()) === 1 && (await page.getByTestId("next-steps").count()) === 0);
      await reloaded(page);
      note("the-choice-is-remembered", `hidden line ${await page.getByTestId("next-steps-hidden").count()}`, (await page.getByTestId("next-steps-hidden").count()) === 1);
      await page.getByTestId("next-steps-hidden").getByRole("button").click(); await page.waitForTimeout(400);
      note("and-the-line-brings-it-back", `card ${await page.getByTestId("next-steps").count()}`, (await page.getByTestId("next-steps").count()) === 1);
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Owner journey red run failed as expected: ${evidence.failure}` : "Owner journey red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Owner journey PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
