// Follow-ups from the independent checker's Re-walk 34 of the Takeoff / Render / 3D batch, walked again at desktop 1280x800 and tablet 834x1112 with real clicks and key presses:
//  1. Takeoff "Apply printed scale": the sheet's own text ("SCALE 1:100 @ A3") is read, the ratio goes into the field and is named, a sheet with no scale text says so, and the
//     button says in words why it is off until a ratio exists; clicking it applies the scale.
//  2. A stored record that cannot be read is said on the Render page and left in storage (it used to show only "Not recorded").
//  3. The note counter counts characters the way the person sees them (an emoji is one) and says "1 character" when one is over.
//  4. The reason Record camera is off is a line on the page for a new project too (it was a hover title only; a tablet has no hover).
//  5. The advice in that reason is something the person can do for any drawing (it named the Prepared reconstruction, which no real drawing has).
//  6. The Design 3D view cannot be zoomed in until the camera is inside the building.
//  8. (R-14) A PNG of a blank 3D view (after a walk) is refused with a sentence instead of being saved as a blank picture with a valid footer.
//  7. The "no vector lines to snap to" sentence no longer calls a vector sheet with filled shapes a scan.
//   node followups.mjs <base url> [--expect-red] [--tag=<name>]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, modelPixels, openDesignWorkspace, openRuffles, repoRootOf, scrollCanvasIntoView, shotWriter, SYNTHETIC_PDF, viewports, wheelOn } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `followups-red${tag ? "-" + tag : ""}.json` : "followups.json");
const UNSCALED = "proof/growth/2026-10-25-plan-trace-locked-scale/fixture/Synthetic-Unscaled-Plan.pdf";
const evidence = makeEvidence({ schema: "xray.checker-followups-34/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF, "Synthetic-Unscaled-Plan.pdf": UNSCALED },
  sourcePaths: ["src/studio/PrintedScaleAction.tsx", "src/studio/printedScaleText.ts", "src/studio/RenderStudio.tsx", "src/studio/modelViewSnapshot.ts", "src/studio/LineworkStatus.tsx", "src/studio/architect/Architect3D.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const EMOJI = "\u{1F600}";
const KEY_PREFIX = "xray:model-view-record:v2:";

const openPdf = async (page, name, path, settle = 3500) => {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles({ name, mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, path)) });
  await page.waitForTimeout(settle);
};
const goTakeoff = async (page) => {
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor(); await page.waitForTimeout(1500);
};
const onScreen = (page, locator) => locator.evaluate((el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, text: el.textContent.replace(/\s+/g, " ").trim() }; });
const storedKeys = (page) => page.evaluate((p) => Object.keys(localStorage).filter((k) => k.startsWith(p)), KEY_PREFIX);

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    // ---- 1 and 7: Takeoff, a sheet that prints its scale
    { const errors = [], run = { name: vp.name, viewport: vp, model: "Takeoff, a sheet that prints SCALE 1:100", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        await openPdf(page, "Synthetic-Printed-Scale-Plan.pdf", SYNTHETIC_PDF); await goTakeoff(page);
        const card = page.locator(".printed-scale-action").first(); await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(1500);
        const found = page.getByTestId("printed-scale-found"), field = page.getByLabel("Printed scale denominator");
        note("the-sheets-own-scale-text-is-found-and-named", `note: ${(await found.innerText()).replace(/\s+/g, " ")}`, /Scale text found on this sheet: 1:100\./.test(await found.innerText()));
        note("the-ratio-is-in-the-field", `field value ${await field.inputValue()}`, (await field.inputValue()) === "100");
        const apply = card.getByRole("button", { name: "Apply printed scale" });
        note("the-apply-button-is-on", `disabled ${await apply.isDisabled()}`, !(await apply.isDisabled()));
        note("no-needs-ratio-line-while-there-is-a-ratio", `${await page.getByTestId("printed-scale-needs-ratio").count()} line(s)`, (await page.getByTestId("printed-scale-needs-ratio").count()) === 0);
        const lineworkText = (await page.locator(".linework-status").first().innerText().catch(() => "")).replace(/\s+/g, " ");
        note("the-snap-sentence-no-longer-calls-a-vector-sheet-a-scan", `snap line: ${lineworkText.slice(0, 160)}`, /no stroked vector lines/.test(lineworkText) && /filled shapes/.test(lineworkText));
        await shot(page, vp.name, "01-printed-scale-found-and-in-the-field.png", "Takeoff > Measure on a sheet that prints SCALE 1:100: the card names what it found and the ratio is in the field");
        await apply.click();
        await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15000 });
        const set = (await page.locator(".printed-scale-ready").first().innerText()).replace(/\s+/g, " ");
        note("clicking-apply-sets-the-scale", `card: ${set.slice(0, 90)}`, /Scale set: 1:100/.test(set));
        await shot(page, vp.name, "02-scale-applied.png", "After clicking Apply printed scale: Scale set: 1:100");
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }

    // ---- 1: a sheet with no scale text
    { const errors = [], run = { name: vp.name, viewport: vp, model: "Takeoff, a sheet with no scale text", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        await openPdf(page, "Synthetic-Unscaled-Plan.pdf", UNSCALED); await goTakeoff(page);
        const card = page.locator(".printed-scale-action").first(); await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(1500);
        const found = page.getByTestId("printed-scale-found"), field = page.getByLabel("Printed scale denominator"), apply = card.getByRole("button", { name: "Apply printed scale" });
        note("a-sheet-without-scale-text-says-so", `note: ${(await found.innerText()).replace(/\s+/g, " ")}`, /No scale text was found on this sheet\. Type the ratio printed on the drawing\./.test(await found.innerText()));
        note("the-field-is-empty-and-the-button-is-off", `field "${await field.inputValue()}", disabled ${await apply.isDisabled()}`, (await field.inputValue()) === "" && (await apply.isDisabled()));
        const why = page.getByTestId("printed-scale-needs-ratio"), seen = await onScreen(page, why);
        note("the-reason-it-is-off-is-a-line-on-the-page", `line (${seen.w}x${seen.h}, on screen ${seen.inside}): ${seen.text}`, seen.inside && seen.h > 8 && seen.h < 70 && seen.w >= 160 && /Enter the printed ratio/.test(seen.text));
        await shot(page, vp.name, "03-no-scale-text-button-off-with-reason.png", "Takeoff > Measure on a sheet with no scale text: the card says none was found, and says why Apply is off");
        await field.fill("100"); await page.waitForTimeout(300);
        note("typing-a-ratio-turns-the-button-on-and-the-line-goes", `disabled ${await apply.isDisabled()}; reason lines ${await why.count()}`, !(await apply.isDisabled()) && (await why.count()) === 0);
        await apply.click();
        await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15000 });
        note("and-clicking-it-applies-the-typed-scale", "the calibration is locked", true);
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }

    // ---- 2 and 3: the Render page, a damaged record and the note counter (Ruffles)
    { const errors = [], run = { name: vp.name, viewport: vp, model: "Render page, a damaged stored record and the note counter", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        const SEL = await openRuffles(page, repoRoot); await scrollCanvasIntoView(page, SEL);
        const goRenders = async () => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.waitForTimeout(1500); };
        const goModel = async () => { await page.getByRole("button", { name: "3D viewer", exact: true }).click(); await page.waitForTimeout(1500); };
        const cardText = async () => (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
        await dragOn(page, SEL, -100, 30); await goRenders();
        const noteField = page.getByLabel("Snapshot note"), record = page.getByRole("button", { name: "Record camera", exact: true });
        // 3. The counter counts what the person sees.
        await noteField.fill(EMOJI.repeat(300)); await page.waitForTimeout(200);
        const count300 = (await page.getByTestId("snapshot-note-count").innerText()).trim();
        note("300-emoji-are-300-characters", `counter "${count300}"; Record camera disabled ${await record.isDisabled()}`, count300 === "300 / 300" && !(await record.isDisabled()));
        await noteField.fill(EMOJI.repeat(301)); await page.waitForTimeout(200);
        const count301 = (await page.getByTestId("snapshot-note-count").innerText()).trim(), problem = (await page.getByTestId("record-blocked-reason").innerText()).replace(/\s+/g, " ");
        note("301-emoji-are-1-character-over-and-it-says-1-character", `counter "${count301}"; line "${problem}"`, count301 === "301 / 300" && /The note is 1 character over the 300 limit\./.test(problem));
        await shot(page, vp.name, "04-one-character-over.png", "301 emoji in the note: the counter says 301 / 300 and the line says 1 character over");
        await noteField.fill("Damaged-record walk");
        await record.click(); await page.waitForTimeout(700);
        const keys = await storedKeys(page);
        note("a-view-is-recorded-and-stored", `${keys.length} stored key(s)`, keys.length === 1);
        // 2. Damage the stored record (what an old or interrupted write leaves), reload, and look at the Render page.
        await page.evaluate(([key]) => localStorage.setItem(key, "{damaged"), [keys[0]]);
        await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000);
        await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200); await goRenders();
        const unreadable = page.getByTestId("record-unreadable"), seen = await onScreen(page, unreadable).catch(() => null);
        note("a-record-that-cannot-be-read-is-said-on-the-page", seen ? `line (on screen ${seen.inside}): ${seen.text}` : "no line", !!seen && seen.inside && /The saved view for this drawing could not be read and was left in place\./.test(seen.text));
        note("the-card-still-says-not-recorded", (await cardText()).slice(0, 120), /Not recorded|No camera recorded/.test(await cardText()));
        note("the-damaged-value-is-still-in-storage", `stored: ${await page.evaluate((k) => localStorage.getItem(k), keys[0])}`, (await page.evaluate((k) => localStorage.getItem(k), keys[0])) === "{damaged");
        await shot(page, vp.name, "05-unreadable-record-said.png", "After a reload with a damaged stored record: the Render page says the saved view could not be read and was left in place");
        // Recording a new view replaces it and the line goes.
        await goModel(); await page.getByRole("button", { name: /^Prepared reconstruction/ }).click(); await page.waitForTimeout(3500); await scrollCanvasIntoView(page, SEL);
        await dragOn(page, SEL, 40, 10); await goRenders();
        await record.click(); await page.waitForTimeout(700);
        note("recording-a-new-view-replaces-it", `unreadable lines ${await unreadable.count()}; stored valid ${await page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)).schema; } catch { return "unparseable"; } }, keys[0])}`,
          (await unreadable.count()) === 0 && (await page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)).schema; } catch { return "unparseable"; } }, keys[0])) === "xray.model-view/v3");
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }

    // ---- 4 and 5: Record camera is off for a new project, with the reason on the page and advice that can be followed
    { const errors = [], run = { name: vp.name, viewport: vp, model: "Render page, a new project and the plan trace", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        const SEL = await openRuffles(page, repoRoot); await scrollCanvasIntoView(page, SEL); await dragOn(page, SEL, -60, 20);
        const goRenders = async () => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.waitForTimeout(1500); };
        // A new project after a model was open in the last one: the case where only a hover title used to say why.
        await page.getByRole("button", { name: /^Project/ }).first().click(); await page.waitForTimeout(600);
        await page.getByRole("button", { name: "New", exact: true }).click(); await page.waitForTimeout(600);
        await page.getByRole("button", { name: "Save and start new project" }).click(); await page.waitForTimeout(3500);
        await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1000); await goRenders();
        const record = page.getByRole("button", { name: "Record camera", exact: true }), line = page.getByTestId("record-blocked-reason");
        note("record-camera-is-off-in-the-new-project", `disabled ${await record.isDisabled()}`, await record.isDisabled());
        const seen = await onScreen(page, line).catch(() => null);
        note("the-reason-is-a-line-on-the-page-not-only-a-hover-title", seen ? `line (${seen.w}x${seen.h}, on screen ${seen.inside}): ${seen.text}` : "no line on the page", !!seen && seen.inside && seen.h > 10 && seen.text.length > 30);
        await shot(page, vp.name, "06-new-project-record-off-with-reason.png", "A new project, Render page: Record camera is off and the reason is a line on the page");
        // Source-linked components on screen (they publish no camera): the advice can be followed.
        await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(1000);
        await openPdf(page, "Synthetic-Printed-Scale-Plan.pdf", SYNTHETIC_PDF, 4500);
        await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1000);
        await page.getByRole("tab", { name: "Source-linked components" }).click().catch(() => {}); await page.waitForTimeout(2500);
        await goRenders();
        const traceLine = (await line.innerText().catch(() => "")).replace(/\s+/g, " "), title = await record.getAttribute("title");
        note("the-advice-names-something-the-person-can-do", `line: ${traceLine.slice(0, 200)}`, /cannot be recorded yet/.test(traceLine) && /PNG button in Model/.test(traceLine));
        note("it-no-longer-sends-the-person-to-a-reconstruction-they-do-not-have", `mentions Prepared reconstruction: ${/Prepared reconstruction/.test(traceLine + (title ?? ""))}`, !/Prepared reconstruction/.test(traceLine + (title ?? "")));
        await shot(page, vp.name, "07-trace-open-record-off-advice.png", "The source-linked components are on screen (they cannot record a camera): Record camera is off and the advice names the 3D model and the PNG button");
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }

    // ---- 6: the Design 3D view near zoom limit
    { const errors = [], run = { name: vp.name, viewport: vp, model: "Design 3D view, zooming in", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        const sel = await openDesignWorkspace(page); await scrollCanvasIntoView(page, sel);
        const position = () => page.locator(sel).first().evaluate((c) => (c.dataset.cameraPosition ?? "").split(",").map(Number));
        const inside = ([x, y, z]) => x > -0.1 && x < 9.1 && z > -0.1 && z < 6.1 && y > -0.1 && y < 3.6;
        const before = await position();
        note("the-camera-starts-outside-the-building", `camera ${before.map((n) => n.toFixed(2)).join(", ")}`, !inside(before));
        await wheelOn(page, sel, -900, { times: 60 }); await page.waitForTimeout(800);
        const after = await position(), pixels = await modelPixels(page, sel, { tolerance: 120 });
        note("a-long-wheel-zoom-in-keeps-the-camera-outside-the-building", `camera ${after.map((n) => n.toFixed(2)).join(", ")} (building x 0 to 9, z 0 to 6, up to 3.5 m)`, !inside(after));
        note("and-the-model-is-still-on-the-canvas", `model pixels ${pixels?.count ?? 0}`, (pixels?.count ?? 0) > 500);
        await shot(page, vp.name, "08-design-zoomed-in-as-far-as-it-goes.png", "Design 3D view after 60 wheel notches in: the camera stops outside the building");
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }

    // ---- R-14: a PNG taken when the view is blank is refused with a sentence, not saved as a blank picture with a valid footer
    { const errors = [], run = { name: vp.name, viewport: vp, model: "Design 3D view, the PNG after a walk", steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      try {
        const sel = await openDesignWorkspace(page); await scrollCanvasIntoView(page, sel);
        await page.getByRole("button", { name: "Walk-through", exact: true }).click();
        const picker = page.locator('svg[aria-label="Choose walking start on floor plan"]').first(); await picker.waitFor();
        const at = await picker.evaluate((svg) => { const q = new DOMPoint(3000, 3000).matrixTransform(svg.getScreenCTM()); return { x: q.x, y: q.y }; });
        await page.mouse.click(at.x, at.y); await picker.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(2500);
        await page.keyboard.press("Escape"); await page.waitForTimeout(1800);
        const flat = await page.evaluate(async (c) => (await import("/src/studio/canvasBlank.ts")).canvasIsBlank(document.querySelector(c)), sel);
        note("after-a-walk-the-orbit-view-has-no-structure", `the app's own blank check says ${flat}`, flat === true);
        const png = page.getByRole("button", { name: "Download design PNG" });
        let downloads = 0; const count = () => { downloads++; }; page.on("download", count);
        await png.click(); await page.waitForTimeout(2000);
        const alertText = (await page.locator('[role="alert"]').allInnerTexts()).join(" | ").replace(/\s+/g, " ");
        note("a-blank-view-is-refused-with-a-sentence", `downloads ${downloads}; alert: ${alertText}`, downloads === 0 && /The 3D view is blank, so there is nothing to save/.test(alertText) && /Press Fit and try again/.test(alertText));
        await shot(page, vp.name, "09-blank-view-png-refused.png", "After Escape from a walk the view is one flat colour; Download design PNG says so instead of saving a blank picture");
        await page.getByRole("button", { name: "Fit", exact: true }).first().click(); await page.waitForTimeout(1500);
        await scrollCanvasIntoView(page, sel);
        const fitted = await modelPixels(page, sel, { tolerance: 120 });
        note("fit-brings-the-model-back", `model pixels ${fitted?.count ?? 0}`, (fitted?.count ?? 0) > 5000);
        const [download] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), png.click()]);
        const bytes = readFileSync(await download.path());
        note("after-fit-the-png-is-saved", `${download.suggestedFilename()}, ${bytes.length} bytes`, bytes.length > 20000 && /3d-view\.png$/.test(download.suggestedFilename()));
        page.off("download", count);
        if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); } }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Follow-ups red run failed as expected: ${evidence.failure}` : "Follow-ups red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Follow-ups PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
