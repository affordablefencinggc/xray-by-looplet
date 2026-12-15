// Copied unchanged from proof/growth/2026-10-30-review3d-design-button-components/browser/components-views.mjs (w-field, code 18612d62) so the R-07/R-08 package re-runs it; see r07-r08-all-surfaces.mjs.
// R-08 ("Snapshot retains camera, selection, model revision and annotation") and R-07 ("Export matches saved camera and material settings") for the
// SOURCE-LINKED COMPONENTS (Visualise > 3D viewer > Source-linked components: the parts read straight from a CAD drawing). w-field, 2026-10-30.
// Headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112, real clicks, drags, wheel and typing.
//
// The drawing is the engine's own synthetic test fixture engine/fixtures/cad/demo-house.dxf (made by make_demo_house.py beside it; 13 placed doors and
// windows), opened with Open drawing; the local development CAD engine reads it (/api/cad-view). Then:
//   1. a component is picked on the canvas, Wireframe and Plan are set, the camera is orbited and zoomed;
//   2. on the Render page the view is recorded with a note: the record keeps the selection, the collapsed note, the camera, the scene (source-components) and
//      its SHA-256, and is kept on this device under the drawing;
//   3. everything is changed (camera, view, display, selection): the record is not the export while it differs;
//   4. Restore camera in Model: camera, selection, Plan and wireframe come back, the canvas pixels equal those at record time, the record is the export, and
//      the PNG (the viewer's PNG button) is named as the recorded view and its model area equals those pixels;
//   5. after a reload the record is read back with its selection and note, and Restore puts the same picture back.
// The camera, selection and options are read from the view the viewer publishes (the app's own modelViewSnapshot module, read only).
//   node components-views.mjs <base url> [--expect-red --tag=<name>] [--viewport=desktop-1280x800|tablet-834x1112]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, modelPixels, openDrawing, repoRootOf, scrollCanvasIntoView, sha, shotWriter, viewports, wheelOn } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8137/";
const red = process.argv.includes("--expect-red");
const viewportFilter = process.argv.find((a) => a.startsWith("--viewport="))?.slice(11);
const selectedViewports = viewports.filter((v) => !viewportFilter || v.name === viewportFilter);
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6) || "red";
const resultPath = join(import.meta.dirname, red ? `components-views-red-${tag}${viewportFilter ? "-" + viewportFilter : ""}.json` : "components-views-green.json");
const FIXTURE = "engine/fixtures/cad/demo-house.dxf";
const evidence = makeEvidence({ schema: "xray.r07-r08.components-views/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "demo-house.dxf (engine synthetic fixture)": FIXTURE },
  sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/componentsRecord.ts", "src/studio/traceRecord.ts", "src/studio/modelViewSnapshot.ts", "src/studio/RenderStudio.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: `runs-components-red-${tag}` });
const NOTE_TYPED = "  Check   the front   door ", NOTE_KEPT = "Check the front door";
const SEL = 'section[aria-label^="Source-linked"] canvas';
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const near = (a, b, eps) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= eps);

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of selectedViewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "the source-linked components of the synthetic demo-house.dxf", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      await openDrawing(page, "demo-house.dxf", "application/dxf", readFileSync(join(repoRoot, FIXTURE)), 5000);
      const openComponents = async () => {
        await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200);
        await page.getByRole("button", { name: "3D viewer", exact: true }).click().catch(() => {});
        const mvToggle = page.locator('[data-testid="model-view-menu-toggle"]').first();
        if (await mvToggle.isVisible().catch(() => false)) { await mvToggle.click().catch(() => {}); await page.waitForTimeout(300); }
        await page.getByRole("tab", { name: "Source-linked components" }).click();
        await page.locator(SEL).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(2500); await scrollCanvasIntoView(page, SEL);
      };
      await openComponents();
      const canvas = () => page.locator(SEL).first();
      const section = () => page.locator('section[aria-label^="Source-linked"]').first();
      const px = () => modelPixels(page, SEL, { tolerance: 60 });
      // The app's own module instance (the URL the Render page imports it from), read only.
      const views = () => page.evaluate(async () => {
        const app = await (await fetch("/src/studio/RenderStudio.tsx")).text();
        const url = app.match(/from "([^"]*\/modelViewSnapshot\.ts(?:\?[^"]*)?)"/)[1];
        const m = await import(url); const latest = m.latestModelView(), saved = m.recordedModelView();
        const pick = (v) => v && { documentId: v.documentId, sceneId: v.sceneId, sceneSha256: v.sceneSha256, selection: v.selection, annotation: v.annotation, view: v.view, position: v.camera.position, target: v.camera.target, zoom: v.camera.zoom };
        return { latest: pick(latest), saved: pick(saved), exportIsRecord: !!saved && m.recordedViewForExport() === saved, blocked: m.recordBlockedReason() };
      });
      const component = async () => (await section().locator("footer").innerText()).replace(/\s+/g, " ");
      const goRenders = async () => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.waitForTimeout(1500); };
      const stored = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record")).map((k) => ({ key: k, value: JSON.parse(localStorage.getItem(k)) })));

      // 1. A component, Plan, wireframe and camera, all by real input.
      const box = await canvas().boundingBox(); let picked = null;
      outer: for (const fy of [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65]) for (const fx of [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7]) {
        await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await page.waitForTimeout(250);
        const shown = (await component()).match(/COMPONENT (.+?) Height:/)?.[1]; if (shown) { picked = shown.split(String.fromCharCode(0xb7)).pop().trim(); break outer; }
      }
      note("a-click-on-the-canvas-selects-a-component", `selected (the Component panel): ${picked ?? "none"}; panel: ${(await component()).slice(0, 140)}`, !!picked);
      await section().getByRole("button", { name: "Wireframe", exact: true }).click(); await page.waitForTimeout(500);
      await dragOn(page, SEL, -120, 40); await wheelOn(page, SEL, -240, { times: 2 }); await page.waitForTimeout(1200);
      const atRecord = (await views()).latest, pixAtRecord = await px();
      note("the-viewer-publishes-the-components-view", JSON.stringify({ scene: atRecord?.sceneId, selection: atRecord?.selection, wireframe: atRecord?.view.wireframe, position: atRecord?.position.map((n) => round(n, 2)) }),
        atRecord?.sceneId === "source-components" && atRecord.selection === picked && atRecord.view.wireframe === true);
      await shot(page, vp.name, "01-components-recorded-state.png", "Source-linked components before recording: a component selected, wireframe, orbited and zoomed");

      // 2. Record with a note.
      await goRenders();
      const blocked = (await page.locator('[data-testid="record-blocked-reason"]').allInnerTexts()).join(" ");
      const recordButton = page.getByRole("button", { name: "Record camera", exact: true });
      note("record-camera-is-offered-for-the-components", `disabled: ${await recordButton.isDisabled()}; reason: "${blocked.slice(0, 200)}"`, !(await recordButton.isDisabled()));
      await page.getByLabel("Snapshot note").fill(NOTE_TYPED);
      await recordButton.click(); await page.waitForTimeout(800);
      const sel = (await page.locator("[data-snapshot-selection]").innerText().catch(() => "")).replace(/\s+/g, " ");
      note("the-record-keeps-the-selection-and-the-collapsed-note", sel || "no record shown", sel.includes(`Selected part: ${picked}`) && sel.includes(`Note: ${NOTE_KEPT}`));
      const cardText = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      note("the-page-names-the-components-scene-and-where-it-is-kept", cardText.match(/Scene [^ ]+ .{0,60}/)?.[0] ?? cardText.slice(0, 120), /Scene source-components/.test(cardText) && /saved with this project on this device/.test(cardText));
      const recorded = await views(), records = await stored();
      note("the-record-keeps-the-camera-and-the-model-revision", `saved camera ${recorded.saved?.position.map((n) => round(n, 2))} vs viewer ${atRecord.position.map((n) => round(n, 2))}; scene ${recorded.saved?.sceneSha256?.slice(0, 16)}; stored ${records.length}`,
        !!recorded.saved && near(recorded.saved.position, atRecord.position, 1e-6) && recorded.saved.sceneSha256 === atRecord.sceneSha256 && records.length === 1 && records[0].value.sceneId === "source-components" && records[0].value.annotation === NOTE_KEPT);
      await page.locator("[data-snapshot-selection]").scrollIntoViewIfNeeded().catch(() => {});
      await shot(page, vp.name, "02-components-recorded-on-render-page.png", "Render page after Record camera: the components' record with its selection, note and scene");

      // 3. Change everything.
      await page.getByRole("button", { name: "Adjust Model camera" }).click(); await page.waitForTimeout(2000);
      await page.getByRole("tab", { name: "Source-linked components" }).click().catch(() => {});
      await canvas().waitFor({ timeout: 90000 }); await page.waitForTimeout(2000); await scrollCanvasIntoView(page, SEL);
      await dragOn(page, SEL, 150, -60); await wheelOn(page, SEL, 300, { times: 3 });
      await section().getByRole("button", { name: "Plan", exact: true }).click(); await page.waitForTimeout(600);
      const after = await views();
      note("everything-is-changed-after-recording", `camera ${after.latest?.position.map((n) => round(n, 2))}; selection ${after.latest?.selection}; plan ${after.latest?.view.plan}; wireframe ${after.latest?.view.wireframe}; record is export: ${after.exportIsRecord}`,
        !near(after.latest.position, atRecord.position, 0.5) && after.latest.view.plan === true && after.exportIsRecord === false);
      await shot(page, vp.name, "03-components-changed.png", "The components after the record: camera and view changed");

      // 4. Restore from the Render page, then export.
      await goRenders();
      await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
      await canvas().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000); await scrollCanvasIntoView(page, SEL);
      const restored = await views(), pixRestored = await px();
      note("restore-reopens-the-components", `scene ${restored.latest?.sceneId} ${restored.latest?.sceneSha256?.slice(0, 16)}`, restored.latest?.sceneSha256 === atRecord.sceneSha256);
      note("restore-puts-the-camera-back", `position ${restored.latest?.position.map((n) => round(n, 3))} vs ${atRecord.position.map((n) => round(n, 3))}`, near(restored.latest.position, atRecord.position, 1e-3) && near(restored.latest.target, atRecord.target, 1e-3));
      note("restore-puts-the-selection-and-display-options-back", `selection ${restored.latest?.selection}; wireframe ${restored.latest?.view.wireframe}; plan ${restored.latest?.view.plan}; panel ${(await component()).slice(0, 100)}`,
        restored.latest.selection === picked && restored.latest.view.wireframe === true && restored.latest.view.plan === false);
      note("the-restored-pixels-are-the-recorded-pixels", `image hash ${pixRestored.hash} vs recorded ${pixAtRecord.hash}`, pixRestored.hash === pixAtRecord.hash);
      note("the-restored-view-is-the-recorded-view-for-export", `record is export: ${restored.exportIsRecord}`, restored.exportIsRecord === true);
      await shot(page, vp.name, "04-components-restored.png", "After Restore camera in Model: the recorded camera, component and display");
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), section().getByRole("button", { name: "PNG", exact: true }).click()]);
      const bytes = readFileSync(await download.path());
      const png = await page.evaluate(async ({ b64, sel }) => {
        const canvas = document.querySelector(sel), w = canvas.width, h = canvas.height;
        const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
        const o = document.createElement("canvas"); o.width = w; o.height = h; const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, w, h).data; let hash = 0;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i & 7) === 0 && (j & 7) === 0) { const k = (j * w + i) * 4; hash = (hash * 31 + d[k] + d[k + 1] * 3 + d[k + 2] * 7) % 1000000007; }
        return { width: img.naturalWidth, height: img.naturalHeight, canvasWidth: w, canvasHeight: h, hash };
      }, { b64: bytes.toString("base64"), sel: SEL });
      note("the-exported-png-is-the-recorded-view", `${download.suggestedFilename()}: ${png.width}x${png.height} (canvas ${png.canvasWidth}x${png.canvasHeight}); model area hash ${png.hash} vs recorded ${pixAtRecord.hash}`,
        bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" && png.width === png.canvasWidth && png.height > png.canvasHeight && png.hash === pixAtRecord.hash && /recorded-view\.png$/.test(download.suggestedFilename()));
      mkdirSync(join(packageDir, "exports-components", red ? `red-${tag}` : "green"), { recursive: true });
      const exportFile = `exports-components/${red ? `red-${tag}` : "green"}/${vp.name}-${download.suggestedFilename()}`;
      writeFileSync(join(packageDir, exportFile), bytes);
      evidence.exports.push({ viewport: vp.name, file: exportFile, bytes: bytes.length, sha256: sha(bytes), ...png });

      // 5. A reload: read back, restore again.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000);
      await openComponents();
      await goRenders();
      const afterReload = (await page.locator("[data-snapshot-selection]").innerText().catch(() => "")).replace(/\s+/g, " ");
      note("after-a-reload-the-record-is-still-there-with-its-selection-and-note", afterReload || "no record shown", afterReload.includes(`Selected part: ${picked}`) && afterReload.includes(`Note: ${NOTE_KEPT}`));
      await page.locator("[data-snapshot-selection]").scrollIntoViewIfNeeded().catch(() => {});
      await shot(page, vp.name, "05-components-record-after-reload.png", "Render page after a reload: the record with its selection and note");
      await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
      await canvas().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000); await scrollCanvasIntoView(page, SEL);
      const again = await views(), pixAgain = await px();
      note("restore-after-a-reload-puts-camera-selection-and-options-back", `position ${again.latest?.position.map((n) => round(n, 3))}; selection ${again.latest?.selection}; wireframe ${again.latest?.view.wireframe}`,
        near(again.latest.position, atRecord.position, 1e-3) && again.latest.selection === picked && again.latest.view.wireframe === true && again.latest.view.plan === false);
      note("after-a-reload-the-restored-pixels-are-still-the-recorded-pixels", `image hash ${pixAgain.hash} vs recorded ${pixAtRecord.hash}`, pixAgain.hash === pixAtRecord.hash);
      await shot(page, vp.name, "06-components-restored-after-reload.png", "The components after a reload and Restore camera in Model");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `red run failed as expected: ${evidence.failure}` : "red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
