// Owner journey part 3, checker Walk 41 (a designer with no plan file): L3, L4, S6 and S1, walked at desktop 1280x800 and tablet 834x1112 with real clicks and key presses:
//  S1. the first screen names drawing from scratch ("Draw it yourself in Design"), and Design then opens on the architectural workspace, not on Source annotations;
//  S6. one project name is used everywhere, with the design name as a sub-label;
//  L3. syncing the design to the material register saves X-Ray's own export of it, which is calibrated at its own scale (no calibration prompt), and the next day Design
//      reopens in the part the person was in;
//  L4. Visualise shows the design itself for that export and never traces it (no trace request is made, and no "no walls were found" message).
//   node journey3.mjs <base url> [--expect-red] [--tag=<name>]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `journey3-red${tag ? "-" + tag : ""}.json` : "journey3.json");
const evidence = makeEvidence({ schema: "xray.owner-journey-3/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/Studio.tsx", "src/studio/authoredExport.ts", "src/studio/designMode.ts", "src/studio/SourceBuildingViewer.tsx", "src/studio/architect/SyncDesignMaterials.tsx", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/LiveWireframeViewer.tsx", "src/studio/gettingStartedSteps.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const currentTab = (page) => page.locator(".workflow-main-tabs button[aria-current]").first().innerText();
const reloaded = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000); };
const state = (page) => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); const d = s.job.documents.find((x) => x.id === s.job.activeDocumentId); return { name: d?.name ?? null, locked: s.currentCalibration.locked, source: s.currentCalibration.source, pane: s.pane, sheet: s.sheet, jobName: s.job.name }; });

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "a designer with no plan file", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    const traceRequests = []; page.on("request", (r) => { if (/\/api\/(source-geometry|plan-trace)/.test(r.url())) traceRequests.push(r.url()); });
    try {
      // S1: the first screen.
      const route = page.getByTestId("draw-it-yourself"), routeText = (await route.innerText()).replace(/\s+/g, " ");
      note("the-first-screen-names-drawing-from-scratch", `line: ${routeText}`, /No plan file\? Draw it yourself in Design\./.test(routeText));
      await shot(page, vp.name, "01-first-screen-draw-it-yourself.png", "First screen: below Open a drawing, a line says No plan file? Draw it yourself in Design");
      await route.getByRole("button", { name: "Draw it yourself in Design" }).click(); await page.waitForTimeout(1500);
      const architectButton = page.getByRole("button", { name: "Architectural workspace", exact: true });
      note("design-opens-on-the-architectural-workspace-not-source-annotations", `Architectural workspace pressed ${await architectButton.getAttribute("aria-pressed")}; tab ${await currentTab(page)}`, (await architectButton.getAttribute("aria-pressed")) === "true" && /Design/.test(await currentTab(page)));
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3000);
      // S6: one project name.
      const head = await page.locator(".architect-header h1").innerText(), sub = await page.getByTestId("design-name").innerText(), header = await page.locator(".project-identity .project-name").innerText();
      note("the-design-screen-uses-the-project-name-with-the-design-name-under-it", `header "${header.trim()}"; design screen "${head}"; sub-label "${sub}"`, head === header.trim() && /^Design: Courtyard studio/.test(sub));
      await shot(page, vp.name, "02-design-opens-on-the-architectural-workspace.png", "Design opens on the architectural workspace: the project name is the title and the design name is a sub-label");

      // L3: sync, then the export is calibrated.
      await page.getByRole("button", { name: "Materials & cost", exact: true }).click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Sync to project material register" }).click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Confirm design change" }).click();
      for (let t = 0; t < 120; t++) { const now = await state(page); if (/^Authored design revision \d+\.pdf$/.test(now.name ?? "") && now.locked) break; await page.waitForTimeout(500); }
      const synced = await state(page);
      note("the-sync-saves-the-design-as-its-own-sheet", `open drawing: ${synced.name}`, /^Authored design revision \d+\.pdf$/.test(synced.name ?? ""));
      note("and-the-sheet-is-calibrated-at-the-design-sheet-scale", `locked ${synced.locked}; source ${synced.source}`, synced.locked === true && synced.source === "declared");
      await reloaded(page);
      note("the-next-day-the-app-reopens-on-design", `tab: ${await currentTab(page)}`, /Design/.test(await currentTab(page)));
      note("and-design-reopens-in-the-architectural-workspace", `Architectural workspace pressed ${await page.getByRole("button", { name: "Architectural workspace", exact: true }).getAttribute("aria-pressed")}`, (await page.getByRole("button", { name: "Architectural workspace", exact: true }).getAttribute("aria-pressed")) === "true");
      await shot(page, vp.name, "03-next-day-design-reopens-where-left-off.png", "After a reload: Design reopens in the architectural workspace where the work was left");
      await page.getByRole("button", { name: "Source annotations", exact: true }).click(); await page.waitForTimeout(800);
      await reloaded(page);
      note("design-remembers-the-part-the-person-chose", `Source annotations pressed ${await page.getByRole("button", { name: "Source annotations", exact: true }).getAttribute("aria-pressed")}`, (await page.getByRole("button", { name: "Source annotations", exact: true }).getAttribute("aria-pressed")) === "true");
      const body = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ");
      note("source-annotations-does-not-ask-to-calibrate-the-authored-sheet", `asks to calibrate: ${/Calibrate this source before drawing/.test(body)}; sketching paused: ${/Sketching paused/.test(body)}`, !/Calibrate this source before drawing/.test(body));
      await shot(page, vp.name, "04-source-annotations-no-calibration-prompt.png", "Source annotations on X-Ray's own export: no calibration prompt");

      // L4: Visualise shows the design, not a trace.
      traceRequests.length = 0;
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1500);
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.locator(".building-canvas canvas").first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
      const visualise = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ");
      note("visualise-says-it-shows-the-design-itself", `notice: ${/X-Ray's own export of your design, so Visualise shows the design itself/.test(visualise)}`, /X-Ray's own export of your design, so Visualise shows the design itself, not a trace of it/.test(visualise));
      note("visualise-does-not-say-no-walls-were-found", `says it: ${/no walls were found|No automatic 3D plan model/i.test(visualise)}`, !/no walls were found|No automatic 3D plan model/i.test(visualise));
      note("no-trace-was-requested-for-the-export", `${traceRequests.length} trace request(s)`, traceRequests.length === 0);
      note("a-3d-model-of-the-design-is-on-screen", `canvas present ${await page.locator(".building-canvas canvas").count()}; project name shown "${(await page.locator(".live-wireframe-controls strong").first().innerText().catch(() => "")).trim()}"`, (await page.locator(".building-canvas canvas").count()) >= 1 && /^Project: Untitled project$/.test((await page.locator(".live-wireframe-controls strong").first().innerText().catch(() => "")).trim()));
      await shot(page, vp.name, "05-visualise-shows-the-design.png", "Visualise on the synced export: the design itself in 3D, with the project name and a line saying why it is not traced");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Owner journey 3 red run failed as expected: ${evidence.failure}` : "Owner journey 3 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Owner journey 3 PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
