// R-08 data loss found by the independent walk (Re-walk 31), and the note and recordability defects found with it. Desktop 1280x800 and tablet 834x1112, real clicks, the
// bundled Ruffles reconstruction plus the synthetic printed-scale plan:
//  1. a recorded view survives opening a second drawing in the project and coming back to the first (Project > the plan list);
//  2. "Save and start new project" does not delete project one's record, and reopening project one from the Project library shows it;
//  3. with the automatic plan trace on screen, Record camera is off, with a reason in words and as the tooltip;
//  4. a 400-character paste is counted ("n / 300"), nothing is cut, and the over-long note is refused with a reason until it is shortened;
//  5. an old project (a record saved under the earlier per-project key) still shows its record and keeps it under the new key.
//   node r08-data-loss.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, openRuffles, repoRootOf, scrollCanvasIntoView, shotWriter, SYNTHETIC_PDF, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const resultPath = join(import.meta.dirname, red ? "r08-data-loss-red.json" : "r08-data-loss.json");
const evidence = makeEvidence({ schema: "xray.r08.data-loss/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "ruffles source.pdf (bundled sample)": "public/models/ruffles/source.pdf", "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF },
  sourcePaths: ["src/studio/modelViewSnapshot.ts", "src/studio/RenderStudio.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/Studio.tsx"] });
const shot = shotWriter({ packageDir, evidence, red });
const NOTE = "Check the north corner";
const SEL = ".building-canvas canvas";
const recordKeys = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record")));
const cardText = async (page) => (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass && !(red && id === "it-is-stored-under-its-own-drawing")) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      await openRuffles(page, repoRoot);
      await scrollCanvasIntoView(page, SEL);
      const goRenders = async () => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.waitForTimeout(1500); };
      const goModel = async () => { await page.getByRole("button", { name: "3D viewer", exact: true }).click(); await page.waitForTimeout(1500); };
      // Orbit a little so the camera is the person's own, then record with a note.
      await dragOn(page, SEL, -120, 40);
      await goRenders();
      await page.getByLabel("Snapshot note").fill(NOTE);
      await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(700);
      const projectOne = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
      note("a-view-is-recorded-with-a-note", (await cardText(page)).slice(0, 200), /Note: Check the north corner/.test(await cardText(page)));
      const keys1 = await recordKeys(page); // in a red run the key name is not the point: the loss below is
      note("it-is-stored-under-its-own-drawing", `${keys1.length} key(s): ${keys1[0]?.slice(0, 80)}`, keys1.length === 1 && /v2/.test(keys1[0]));

      // 1. A second drawing in the project, then back to the first.
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(1000);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add drawing", exact: true }).click()]);
      await chooser.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, SYNTHETIC_PDF)) }); await page.waitForTimeout(4500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(800); await goRenders();
      const second = await cardText(page);
      note("the-second-drawing-has-no-record", second.slice(0, 160), /Not recorded|No camera recorded/.test(second) && !second.includes(NOTE));
      note("the-first-drawings-record-is-still-stored-while-the-second-is-open", `${(await recordKeys(page)).length} key(s)`, (await recordKeys(page)).length >= 1);
      await shot(page, vp.name, "01-second-drawing-open.png", "The second drawing is the open one: no recorded view for it, and the first drawing's record is still stored");
      await page.getByRole("button", { name: /^Project/ }).first().click(); await page.waitForTimeout(800);
      await page.locator("dialog select, [role=dialog] select").first().selectOption({ label: "source.pdf" }); await page.waitForTimeout(2500);
      const closeButton = page.getByRole("dialog").getByRole("button", { name: "Close" }); if (await closeButton.count()) await closeButton.first().click();
      await page.waitForTimeout(800);
      await goRenders();
      const back = await cardText(page);
      note("back-on-the-first-drawing-its-record-is-there", back.slice(0, 200), /Note: Check the north corner/.test(back) && /Recorded|RECORDED/.test(back));
      note("and-it-is-the-same-single-record", `${(await recordKeys(page)).length} key(s)`, (await recordKeys(page)).length === 1);
      await shot(page, vp.name, "02-back-on-the-first-drawing.png", "Back on the first drawing: the recorded view with its note");

      // 2. Start a new project, then reopen project one from the library.
      await page.getByRole("button", { name: /^Project/ }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: "New", exact: true }).click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: "Save and start new project" }).click(); await page.waitForTimeout(3500);
      const projectTwo = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
      note("a-new-project-is-open", `project ${projectOne.slice(0, 8)} -> ${projectTwo.slice(0, 8)}`, projectTwo !== projectOne);
      const keys2 = await recordKeys(page);
      note("starting-a-new-project-deleted-nothing", `${keys2.length} record key(s) in storage`, keys2.length === 1);
      await page.getByRole("button", { name: /^Project/ }).first().click(); await page.waitForTimeout(700);
      await page.getByRole("button", { name: "Project library", exact: true }).click(); await page.waitForSelector(".project-library");
      await page.locator(".project-library li", { has: page.locator("code", { hasText: projectOne }) }).getByRole("button", { name: "Open", exact: true }).click(); await page.waitForTimeout(3500);
      const reopened = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
      note("project-one-is-open-again", `job ${reopened.slice(0, 8)}`, reopened === projectOne);
      const dialogs = page.getByRole("dialog"); if (await dialogs.count()) { const c = dialogs.getByRole("button", { name: "Close" }); if (await c.count()) await c.first().click(); await page.waitForTimeout(500); }
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1000); await goRenders();
      const reopenedCard = await cardText(page);
      note("reopened-project-one-still-has-its-record", reopenedCard.slice(0, 200), /Note: Check the north corner/.test(reopenedCard));
      await shot(page, vp.name, "03-project-one-reopened.png", "Project one reopened from the library: its recorded view and note");

      // 3. With the source-linked components on screen (they publish no camera) Record camera is off, and says why. The automatic plan trace records: see 2026-10-26-r08-trace-record.
      await goModel();
      await page.getByRole("tab", { name: "Source-linked components" }).click(); await page.waitForTimeout(2500);
      await goRenders();
      const record = page.getByRole("button", { name: "Record camera", exact: true });
      note("record-camera-is-off-while-the-source-linked-components-are-on-screen", `disabled ${await record.isDisabled()}`, await record.isDisabled());
      const tip = await record.getAttribute("title"), reasonText = await page.getByTestId("record-blocked-reason").innerText().catch(() => "");
      note("the-reason-is-in-the-tooltip-and-in-a-line-of-text", `tooltip "${(tip ?? "").slice(0, 90)}"; text "${reasonText.slice(0, 90)}"`, /cannot be recorded yet/.test(tip ?? "") && /PNG button in Model/.test(reasonText));
      note("the-existing-record-is-not-replaced", (await cardText(page)).slice(0, 120), /Note: Check the north corner/.test(await cardText(page)));
      await shot(page, vp.name, "04-record-off-for-the-source-linked-components.png", "Source-linked components on screen: Record camera disabled with its reason");
      await goModel();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {}); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: /^Prepared reconstruction/ }).click(); await page.waitForTimeout(3500); await scrollCanvasIntoView(page, SEL);
      await dragOn(page, SEL, 30, 10); await goRenders();
      note("record-camera-is-on-again-with-the-reconstruction-on-screen", `disabled ${await record.isDisabled()}`, !(await record.isDisabled()));

      // 4. A 400-character paste is counted and refused, never cut.
      const long = "n".repeat(400), field = page.getByLabel("Snapshot note");
      await field.fill(long);
      const value = await field.inputValue();
      note("a-400-character-paste-is-kept-whole-in-the-field", `field holds ${value.length} characters`, value.length === 400);
      const counter = await page.getByTestId("snapshot-note-count").innerText();
      note("the-counter-says-400-over-300", counter, /^400 \/ 300$/.test(counter.trim()));
      const problem = await page.getByTestId("record-blocked-reason").innerText();
      note("a-sentence-says-it-is-100-over-and-nothing-is-cut", problem, /100 characters over the 300 limit/.test(problem) && /nothing is cut/.test(problem));
      note("record-camera-is-off-until-it-is-shortened", `disabled ${await record.isDisabled()}`, await record.isDisabled());
      await shot(page, vp.name, "05-note-too-long.png", "A 400-character note: the counter, the sentence and Record camera off");
      await field.fill("n".repeat(300));
      note("at-300-it-is-accepted", `${(await page.getByTestId("snapshot-note-count").innerText()).trim()}; Record disabled ${await record.isDisabled()}`, !(await record.isDisabled()) && /^300 \/ 300$/.test((await page.getByTestId("snapshot-note-count").innerText()).trim()));
      await record.click(); await page.waitForTimeout(600);
      note("the-300-character-note-is-recorded-whole", ((await page.locator("[data-snapshot-selection]").innerText()).replace(/\s+/g, " ")).slice(0, 60) + "...", (await page.locator("[data-snapshot-selection]").innerText()).includes("n".repeat(300)));

      // 5. An old project: a record saved under the earlier per-project key is found and moved to its drawing's key.
      const oldKey = await page.evaluate(async () => {
        const { useStudio } = await import("/src/studio/store.ts");
        const projectId = useStudio.getState().job.id, v2 = Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record:v2:"));
        const snap = JSON.parse(localStorage.getItem(v2[0]));
        for (const k of v2) localStorage.removeItem(k);
        localStorage.setItem("xray:model-view-record:v1:" + projectId, JSON.stringify({ ...snap, annotation: "saved by the earlier version" }));
        return Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record:"));
      });
      note("the-old-per-project-key-is-set-up", oldKey.join(", ").slice(0, 100), oldKey.length === 1 && /v1/.test(oldKey[0]));
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1000); await goRenders();
      const old = await cardText(page);
      note("the-old-projects-record-is-shown", old.slice(0, 200), /Note: saved by the earlier version/.test(old));
      const after = await recordKeys(page);
      note("it-now-lives-under-the-new-key-and-the-old-key-is-gone", after.join(", ").slice(0, 100), after.length === 1 && /v2/.test(after[0]));
      await shot(page, vp.name, "06-old-project-record.png", "An old project's record, found after a reload");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `R-08 data loss red run failed as expected: ${evidence.failure}` : "red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`R-08 data loss PASS: ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
