// R-08 (a): a viewpoint recorded on the automatic plan trace, the model the owner actually uses. Desktop 1280x800 and tablet 834x1112, real clicks and drags, the synthetic
// printed-scale plan: Record camera is on while the trace is on screen; the view is recorded with the roof hidden after an orbit, everything is then changed, Restore camera in
// Model puts the same picture back (compared pixel for pixel), the record survives a reload, and a record taken of an earlier trace is refused in words instead of being applied.
//   node r08-trace-record.mjs <base url> [--expect-red] [--tag=<name>]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, modelPixels, openPlanTrace, repoRootOf, scrollCanvasIntoView, shotWriter, SYNTHETIC_PDF, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `r08-trace-record-red${tag ? "-" + tag : ""}.json` : "r08-trace-record.json");
const evidence = makeEvidence({ schema: "xray.r08.trace-record/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF },
  sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/LiveWireframeViewer.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/traceRecord.ts", "src/studio/modelViewSnapshot.ts", "src/studio/RenderStudio.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const SEL = "section.live-wireframe canvas";
const KEY = "xray:model-view-record:v2:";

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "automatic plan trace (Visualise)", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      await openPlanTrace(page, repoRoot); await scrollCanvasIntoView(page, SEL);
      const goRenders = async () => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.waitForTimeout(1500); };
      const goModel = async () => { await page.getByRole("button", { name: "3D viewer", exact: true }).click(); await page.waitForTimeout(2000); };
      const toggle = async (name) => { await page.locator("section.live-wireframe").getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(500); };
      const pressed = async (name) => page.locator("section.live-wireframe").getByRole("button", { name, exact: true }).first().getAttribute("aria-pressed");
      const cardText = async () => (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      const stored = () => page.evaluate((p) => Object.entries(localStorage).filter(([k]) => k.startsWith(p)).map(([k, v]) => [k, v]), KEY);

      // The person's own view: roof hidden, orbited.
      await toggle("Roof"); await dragOn(page, SEL, -130, 45); await scrollCanvasIntoView(page, SEL); await page.waitForTimeout(600);
      const atRecord = await modelPixels(page, SEL, { tolerance: 60 });
      await shot(page, vp.name, "01-trace-with-the-roof-hidden-and-orbited.png", "The plan trace with the roof hidden and the view orbited: the view that will be recorded");
      await goRenders();
      const record = page.getByRole("button", { name: "Record camera", exact: true });
      note("record-camera-is-on-while-the-plan-trace-is-on-screen", `disabled ${await record.isDisabled()}`, !(await record.isDisabled()));
      await page.getByLabel("Snapshot note").fill("Trace, roof off");
      await record.click(); await page.waitForTimeout(800);
      note("the-card-says-recorded-with-the-note", (await cardText()).slice(0, 220), /Recorded|RECORDED/.test(await cardText()) && /Note: Trace, roof off/.test(await cardText()));
      const keys = await stored(), parsed = JSON.parse(keys[0]?.[1] ?? "{}");
      note("it-is-stored-as-a-plan-trace-view-with-the-roof-off", `${keys.length} key(s); scene ${parsed.sceneId}; roof ${parsed.view?.roof}; plan ${parsed.view?.plan}`, keys.length === 1 && parsed.sceneId === "plan-trace" && parsed.view?.roof === false && parsed.view?.plan === false);
      await shot(page, vp.name, "02-recorded-on-the-render-page.png", "Render page: the plan trace's camera is recorded with its note");

      // Everything changed.
      await goModel(); await page.waitForTimeout(1500); await scrollCanvasIntoView(page, SEL);
      await toggle("Plan"); await dragOn(page, SEL, 90, -30); await page.waitForTimeout(600);
      const changed = await modelPixels(page, SEL, { tolerance: 60 });
      note("the-view-was-really-changed", `image hash ${atRecord.hash} -> ${changed.hash}; roof pressed ${await pressed("Roof")}`, changed.hash !== atRecord.hash && (await pressed("Roof")) === "true");
      await goRenders();
      await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(2500);
      await page.locator(SEL).first().waitFor({ timeout: 90000 }); await scrollCanvasIntoView(page, SEL); await page.waitForTimeout(1200);
      const restored = await modelPixels(page, SEL, { tolerance: 60 });
      note("restore-puts-the-same-picture-back", `image hash ${restored.hash} vs recorded ${atRecord.hash}`, restored.hash === atRecord.hash);
      note("and-the-roof-is-hidden-again", `roof pressed ${await pressed("Roof")}`, (await pressed("Roof")) === "false");
      await shot(page, vp.name, "03-restored-in-model.png", "After Restore camera in Model: the recorded picture is back, roof hidden");

      // A reload.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200);
      await goRenders();
      note("after-a-reload-the-record-is-still-there", (await cardText()).slice(0, 200), /Note: Trace, roof off/.test(await cardText()));
      await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(2500);
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.locator(SEL).first().waitFor({ timeout: 90000 }); await scrollCanvasIntoView(page, SEL); await page.waitForTimeout(2500);
      const afterReload = await modelPixels(page, SEL, { tolerance: 60 });
      note("restore-after-a-reload-puts-the-same-picture-back", `image hash ${afterReload.hash} vs recorded ${atRecord.hash}`, afterReload.hash === atRecord.hash);
      await shot(page, vp.name, "04-restored-after-reload.png", "After a reload and Restore camera in Model: the same picture again");

      // A record of an earlier trace is refused in words and changes nothing.
      await goRenders();
      await page.evaluate((p) => { for (const [k, v] of Object.entries(localStorage)) if (k.startsWith(p)) { const o = JSON.parse(v); o.sceneSha256 = "a".repeat(64); localStorage.setItem(k, JSON.stringify(o)); } }, KEY);
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200); await goRenders();
      await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(2500);
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.locator(SEL).first().waitFor({ timeout: 90000 }); await scrollCanvasIntoView(page, SEL); await page.waitForTimeout(2500);
      const stale = page.getByTestId("trace-restore-stale"), staleText = (await stale.innerText().catch(() => "")).replace(/\s+/g, " ");
      note("a-record-of-an-earlier-trace-is-refused-in-words", `note: ${staleText.slice(0, 200)}`, /was taken of an earlier trace of this drawing/.test(staleText));
      await shot(page, vp.name, "05-earlier-trace-refused.png", "A record whose trace has changed is not applied: the viewer says so and keeps its own view");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `R-08 trace red run failed as expected: ${evidence.failure}` : "R-08 trace red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`R-08 trace PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
