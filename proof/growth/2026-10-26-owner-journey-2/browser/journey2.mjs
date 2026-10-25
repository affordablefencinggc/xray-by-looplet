// Owner journey part 2, checker Walk 37 (S1) and Walk 39 (L1, L4, L5), walked at desktop 1280x800 and tablet 834x1112 with real clicks and key presses:
//  L1. the command list finds an industry worksheet by name ("electrical"), and the Estimate section opens on it;
//  L4. the next day the app opens on Estimate with the section open on the worksheet last used;
//  L5. Checks for a job with no drawing says the drawing checks do not apply, instead of listing blockers for steps that cannot have happened;
//  S1. the 3D screen no longer opens on a framing failure: the model comes first and the notice under it says in builder words how many walls are too thick, with no internal ids.
//  Words. the ten words a first-time builder had to guess (MCP, Checks, Scope, Run, Gate, Marker, Evidence layers, Drawing lineage, the two model views, Isometric, Regenerate) each say what they mean.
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

    // ---- the ten words a first-time builder had to guess: each says what it means, on hover and (for the two in the way of a first look) on the page
    { const errors = [], run = { name: vp.name, viewport: vp, model: "plain words", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        const title = async (locator) => (await locator.first().getAttribute("title")) ?? "";
        note("mcp-says-what-it-is", `title: ${await title(page.getByRole("button", { name: "MCP connections" }))}`, /MCP lets another AI assistant/.test(await title(page.getByRole("button", { name: "MCP connections" }))));
        note("checks-says-what-it-is", `title: ${await title(page.locator(".workflow-checks"))}`, /Checks lists what is still open/.test(await title(page.locator(".workflow-checks"))));
        const { readFileSync } = await import("node:fs");
        const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
        await chooser.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, SYNTHETIC_PDF)) }); await page.waitForTimeout(4000);
        await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor(); await page.waitForTimeout(1500);
        const expand = page.getByRole("button", { name: /^Expand measurement tools/ }); if (await expand.count()) { await expand.click(); await page.waitForTimeout(500); }
        for (const [name, pattern] of [["Run", /A run is a length/], ["Gate", /A gate is an opening/], ["Marker", /A marker is a labelled point/]]) {
          const t = await title(page.locator("fieldset.measure-tools button", { hasText: new RegExp("^" + name) }));
          note(`${name.toLowerCase()}-says-what-it-is`, `title: ${t}`, pattern.test(t));
        }
        note("scope-says-what-it-is", `title: ${await title(page.getByRole("button", { name: "Drawing scope" }))}`, /Scope puts a magnifier/.test(await title(page.getByRole("button", { name: "Drawing scope" }))));
        const lineage = await title(page.locator(".eyebrow", { hasText: "Drawing lineage" }));
        note("drawing-lineage-says-what-it-is", `title: ${lineage}`, /which drawing, revision and sheet/.test(lineage));
        const hint = page.getByTestId("evidence-layers-hint").first();
        note("evidence-layers-says-what-it-is-on-the-page", `line: ${(await hint.innerText()).trim()}; title ${await title(page.locator("h2.kicker", { hasText: "Evidence layers" }))}`, /What the project has recorded so far/.test(await hint.innerText()) && /counts what the project has recorded/.test(await title(page.locator("h2.kicker", { hasText: "Evidence layers" }))));
        await shot(page, vp.name, "06-takeoff-plain-words.png", "Takeoff: the evidence layers line, and the tools with their one-line meanings on hover");
        await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200);
        await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
        await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
        const modelHint = page.getByTestId("model-views-hint").first(), seen = await box(modelHint);
        note("the-two-model-views-are-explained-on-the-page", `line (on screen ${seen.inside}): ${seen.text.slice(0, 160)}`, seen.inside && /Existing building visualisation is a 3D model traced from your plan/.test(seen.text));
        note("source-linked-components-says-what-it-is", `title: ${await title(page.getByRole("tab", { name: "Source-linked components" }))}`, /parts read straight from a CAD drawing/.test(await title(page.getByRole("tab", { name: "Source-linked components" }))));
        note("existing-building-visualisation-says-what-it-is", `title: ${await title(page.getByRole("tab", { name: "Existing building visualisation" }))}`, /3D model traced from the walls and openings/.test(await title(page.getByRole("tab", { name: "Existing building visualisation" }))));
        note("isometric-says-what-it-is", `title: ${await title(page.getByRole("button", { name: "Isometric", exact: true }))}`, /three-quarter view from above/.test(await title(page.getByRole("button", { name: "Isometric", exact: true }))));
        note("regenerate-says-what-it-is", `title: ${await title(page.getByRole("button", { name: "Regenerate from current PDF" }))}`, /traces the plan again/.test(await title(page.getByRole("button", { name: "Regenerate from current PDF" }))));
        await shot(page, vp.name, "07-visualise-plain-words.png", "Visualise: a line says what the two model views are");
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Owner journey 2 red run failed as expected: ${evidence.failure}` : "Owner journey 2 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Owner journey 2 PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
