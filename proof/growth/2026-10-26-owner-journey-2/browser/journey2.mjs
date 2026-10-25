// Owner journey part 2, checker Walk 37 (S1) and Walk 39 (L1, L4, L5), walked at desktop 1280x800 and tablet 834x1112 with real clicks and key presses:
//  L1. the command list finds an industry worksheet by name ("electrical"), and the Estimate section opens on it;
//  L4. the next day the app opens on Estimate with the section open on the worksheet last used;
//  L5. Checks for a job with no drawing says the drawing checks do not apply, instead of listing blockers for steps that cannot have happened;
//  S1. the 3D screen no longer opens on a framing failure: the model comes first and the notice under it says in builder words how many walls are too thick, with no internal ids.
//   node journey2.mjs <base url> [--expect-red] [--tag=<name>]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, openPlanTrace, repoRootOf, shotWriter, SYNTHETIC_PDF, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `journey2-red${tag ? "-" + tag : ""}.json` : "journey2.json");
const evidence = makeEvidence({ schema: "xray.owner-journey-2/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF },
  sourcePaths: ["src/studio/Studio.tsx", "src/studio/paletteCommands.ts", "src/studio/industries/industryChoice.ts", "src/studio/industries/IndustryDraftWorkbench.tsx", "src/studio/LiveWireframeViewer.tsx", "src/studio/traceFraming.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const currentTab = (page) => page.locator(".workflow-main-tabs button[aria-current]").first().innerText();
const reloaded = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000); };
const box = (locator) => locator.evaluate((el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), text: el.textContent.replace(/\s+/g, " ").trim(), inside: r.top >= 0 && r.bottom <= innerHeight }; });

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    // ---- L1 and L4: the command list and the remembered worksheet
    { const errors = [], run = { name: vp.name, viewport: vp, model: "industry worksheets: command list and reopen", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        await page.keyboard.press("Control+k"); await page.waitForTimeout(500);
        const palette = page.getByRole("dialog"), input = palette.getByRole("combobox").or(palette.getByRole("textbox")).first();
        await input.fill("electrical"); await page.waitForTimeout(400);
        const options = (await palette.getByRole("option").allInnerTexts().catch(() => [])).map((t) => t.replace(/\s+/g, " ").trim());
        note("the-command-list-finds-electrical-by-name", `first results: ${options.slice(0, 3).join(" | ")}`, /Electrical worksheet/.test(options[0] ?? ""));
        await shot(page, vp.name, "01-command-list-finds-electrical.png", "Commands: typing electrical finds Estimate: Electrical worksheet");
        await page.keyboard.press("Enter"); await page.waitForTimeout(1800);
        note("it-goes-to-estimate", `tab: ${await currentTab(page)}`, /Estimate/.test(await currentTab(page)));
        const section = page.locator("details.industry-workbench"), pick = page.getByLabel("Industry worksheet", { exact: true });
        note("the-section-is-open-on-electrical", `open ${await section.evaluate((el) => el.open)}; worksheet ${await pick.inputValue()}`, (await section.evaluate((el) => el.open)) && (await pick.inputValue()) === "electrical");
        await shot(page, vp.name, "02-estimate-opens-on-the-electrical-worksheet.png", "The Estimate section Industry worksheets is open on the Electrical worksheet");
        await reloaded(page);
        note("the-next-day-the-app-opens-on-estimate", `tab: ${await currentTab(page)}`, /Estimate/.test(await currentTab(page)));
        note("with-the-section-open-on-the-worksheet-last-used", `open ${await section.evaluate((el) => el.open)}; worksheet ${await pick.inputValue()}`, (await section.evaluate((el) => el.open)) && (await pick.inputValue()) === "electrical");
        await pick.selectOption("plumbing"); await page.waitForTimeout(600);
        await reloaded(page);
        note("a-worksheet-chosen-by-hand-is-remembered-too", `worksheet ${await pick.inputValue()}`, (await pick.inputValue()) === "plumbing");
        await section.locator("summary").click(); await page.waitForTimeout(400);
        await reloaded(page);
        note("a-section-the-person-closed-stays-closed", `open ${await section.evaluate((el) => el.open)}`, !(await section.evaluate((el) => el.open)));
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }

    // ---- L5: Checks with no drawing, then with one
    { const errors = [], run = { name: vp.name, viewport: vp, model: "Checks with and without a drawing", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(1500);
        const none = page.getByTestId("review-no-drawing"), seen = await box(none);
        note("a-job-with-no-drawing-says-the-drawing-checks-do-not-apply", `section (${seen.w}x${seen.h}, on screen ${seen.inside}): ${seen.text.slice(0, 200)}`, seen.inside && /No drawing yet, so the drawing checks do not apply/.test(seen.text));
        const body = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ");
        note("it-does-not-list-blockers-for-steps-that-cannot-have-happened", `mentions "blockers": ${/\d+ blockers/.test(body)}`, !/\d+ blockers/.test(body));
        await shot(page, vp.name, "03-checks-without-a-drawing.png", "Checks on a job with no drawing: No drawing yet, so the drawing checks do not apply");
        await page.getByRole("button", { name: "Go to Drawings to open one" }).click(); await page.waitForTimeout(900);
        note("its-button-goes-to-drawings", `tab: ${await currentTab(page)}`, /Drawings/.test(await currentTab(page)));
        const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
        const { readFileSync } = await import("node:fs");
        await chooser.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, SYNTHETIC_PDF)) }); await page.waitForTimeout(4000);
        await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(1500);
        const withPlan = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ");
        note("with-a-drawing-the-checks-are-listed-as-before", `no-drawing section ${await page.getByTestId("review-no-drawing").count()}; blockers heading ${/\d+ blockers/.test(withPlan)}`, (await page.getByTestId("review-no-drawing").count()) === 0 && /\d+ blockers/.test(withPlan));
        await shot(page, vp.name, "04-checks-with-a-drawing.png", "Checks once a drawing is open: the readiness list is back");
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }

    // ---- S1: the 3D screen leads with the model, and the framing notice is in builder words under it
    { const errors = [], run = { name: vp.name, viewport: vp, model: "plan trace, framing notice", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        const sel = await openPlanTrace(page, repoRoot);
        await page.getByTestId("live-trace-framing-error").waitFor({ timeout: 60000 });
        const canvas = await box(page.locator(sel).first()), notice = await box(page.getByTestId("live-trace-framing-error"));
        note("the-notice-is-under-the-3d-model-not-above-it", `canvas ${canvas.top}-${canvas.bottom}; notice ${notice.top}-${notice.bottom}`, notice.top >= canvas.bottom - 2);
        note("it-says-in-builder-words-how-many-walls-are-too-thick", `notice: ${notice.text.slice(0, 260)}`, /Wall framing was not drawn: No wall in this trace could be framed\. \d+ walls are thicker than the framing rules allow \(\d+ mm against a limit of 200 mm\), so they were not framed\./.test(notice.text));
        note("it-shows-no-internal-ids-and-no-and-more", `ids ${/wall-h-\d|opening-\d/.test(notice.text)}; "and N more" ${/and \d+ more/.test(notice.text)}`, !/wall-h-\d|opening-\d/.test(notice.text) && !/and \d+ more/.test(notice.text));
        note("it-says-the-model-is-not-affected", `says so ${/The 3D plan model above is not affected/.test(notice.text)}`, /The 3D plan model above is not affected/.test(notice.text));
        const above = await page.evaluate(() => { const model = document.querySelector("section.live-wireframe canvas")?.getBoundingClientRect().top ?? 0; const stray = [...document.querySelectorAll("section.live-wireframe .live-wireframe-notice")].filter((el) => el.getBoundingClientRect().top < model && /Wall framing/.test(el.textContent)); return stray.length; });
        note("nothing-about-framing-is-above-the-model", `${above} framing notice(s) above it`, above === 0);
        await shot(page, vp.name, "05-3d-model-first-framing-notice-below.png", "The plan trace: the 3D model comes first, and the framing notice under it says how many walls are too thick");
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Owner journey 2 red run failed as expected: ${evidence.failure}` : "Owner journey 2 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Owner journey 2 PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
