// Copied unchanged from proof/growth/2026-10-30-review3d-design-button-components/browser/design-views-button.mjs (w-field, code 18612d62) so the R-07/R-08 package re-runs it; see r07-r08-all-surfaces.mjs.
// R-08 ("Snapshot retains camera, selection, model revision and annotation") and R-07 ("Export matches saved camera and material settings") for an AUTHORED
// DESIGN (Visualise > 3D viewer > Authored design). Headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112.
// This is proof/growth/2026-10-30-review3d-R-07-R-08-design-views/browser/design-views.mjs with one change: the design is shown with the "Show my design"
// button (button-lib.mjs), in step 0 and again after the reload, instead of the assistant's show_design_in_model function. Everything else is unchanged.
//
// The demonstration design (Design > Architectural workspace > Load demonstration) is shown beside a synthetic SVG drawing with Visualise > 3D viewer >
// "Show my design". Then, with real clicks, drags, wheel and keys:
//   1. a part is selected on the canvas, Wireframe and the Roof toggle are set, the camera is orbited and zoomed, and a Visual settings look is set (Cobalt,
//      lighting up 4 steps, Storm front, weather down 3 steps, animation off);
//   2. on the Render page the view is recorded with a note: the record keeps the selection, the collapsed note, the camera, the scene SHA-256 and every
//      Visual setting, and is kept on this device;
//   3. everything is changed (camera, selection, look): the record is not the export while it differs;
//   4. Restore camera in Model: camera, selection, options and Visual settings come back, the canvas pixels equal those at record time, the record is the
//      export, and the downloaded PNG's model area equals them;
//   5. the page is reloaded, the design shown again: the record is read back with its selection and note, and Restore puts the same picture back.
// The canvas's own telemetry (data-camera-*, data-selected-part, data-display-mode, data-roof, data-scene-sha256, data-appearance) is read, never set.
//   node design-views.mjs <base url> [--expect-red --tag=<name>] [--viewport=desktop-1280x800|tablet-834x1112]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, modelPixels, repoRootOf, scrollCanvasIntoView, sha, shotWriter, viewports, wheelOn } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { openDesignWithButton, showDesignWithButton } from "./button-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8137/";
const red = process.argv.includes("--expect-red");
const viewportFilter = process.argv.find((a) => a.startsWith("--viewport="))?.slice(11);
const selectedViewports = viewports.filter((v) => !viewportFilter || v.name === viewportFilter);
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6) || "red";
const resultPath = join(import.meta.dirname, red ? `design-views-red-${tag}${viewportFilter ? "-" + viewportFilter : ""}.json` : "design-views-green.json");
const evidence = makeEvidence({ schema: "xray.r07-r08.design-views-button/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/modelViewSnapshot.ts", "src/studio/RenderStudio.tsx", "src/studio/renderViewTarget.ts", "src/studio/SourceBuildingViewer.tsx", "src/studio/ShowDesignButton.tsx", "src/studio/showDesignInViewer.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: `runs-red-${tag}` });
const NOTE_TYPED = "  Check   the stair   corner ", NOTE_KEPT = "Check the stair corner";
const SEL = ".building-canvas canvas";
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const near = (a, b, eps) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= eps);
/** The same settings whatever order their keys were written in. */
const look = (value) => value ? JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))) : "null";

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of selectedViewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "the demonstration design shown as Authored design in Visualise", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      run.buttonWords = await openDesignWithButton(page);
      note("the-design-is-shown-with-the-show-my-design-button", `pressed "${run.buttonWords}"`, run.buttonWords === "Show my design");
      const canvas = () => page.locator(SEL).first();
      const tele = () => canvas().evaluate((c) => ({ pos: c.dataset.cameraPosition.split(",").map(Number), target: c.dataset.cameraTarget.split(",").map(Number), zoom: Number(c.dataset.cameraZoom),
        selected: c.dataset.selectedPart ?? "", mode: c.dataset.displayMode, roof: c.dataset.roof, scene: c.dataset.sceneSha256, appearance: JSON.parse(c.dataset.appearance ?? "null") }));
      const px = () => modelPixels(page, SEL, { tolerance: 120 });
      // The app's own module instance (the URL the Render page imports it from), read only.
      const views = () => page.evaluate(async () => {
        const app = await (await fetch("/src/studio/RenderStudio.tsx")).text();
        const url = app.match(/from "([^"]*\/modelViewSnapshot\.ts(?:\?[^"]*)?)"/)[1];
        const m = await import(url); const latest = m.latestModelView(), saved = m.recordedModelView();
        return { latest: latest && { documentId: latest.documentId, sceneId: latest.sceneId }, saved: saved && { documentId: saved.documentId, sourceSha256: saved.sourceSha256, sceneSha256: saved.sceneSha256, selection: saved.selection, annotation: saved.annotation, appearance: saved.appearance ?? null, position: saved.camera.position },
          exportIsRecord: !!saved && m.recordedViewForExport() === saved };
      });
      const storedRecords = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record")).map((k) => ({ key: k, value: JSON.parse(localStorage.getItem(k)) })));
      const goRenders = async () => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.waitForTimeout(1500); };
      const panel = page.locator("#building-visual-panel");
      const openSettings = async () => { if (!(await panel.isVisible().catch(() => false))) await page.getByRole("button", { name: "Visual settings" }).first().click(); await panel.waitFor(); };
      const closeSettings = async () => { if (await panel.isVisible().catch(() => false)) await page.getByRole("button", { name: "Close visual settings" }).click(); };
      const slide = async (label, key, times) => { const slider = panel.getByLabel(label, { exact: true }); await slider.focus(); for (let i = 0; i < times; i++) await page.keyboard.press(key); };
      const showDesign = async () => {
        await page.getByRole("button", { name: /^Authored design/ }).click();
        await canvas().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000); await scrollCanvasIntoView(page, SEL);
      };
      await scrollCanvasIntoView(page, SEL);
      const designScene = (await tele()).scene;
      note("the-authored-design-is-the-model-in-model", `scene ${designScene?.slice(0, 16)}; latest view ${JSON.stringify((await views()).latest)}`, (await views()).latest?.documentId === "designed");

      // 1. Part, display options, camera and look, all by real input.
      await page.getByRole("button", { name: "Wireframe", exact: true }).click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /^Roof/ }).first().click(); await page.waitForTimeout(600);
      await scrollCanvasIntoView(page, SEL);
      const box = await canvas().boundingBox(); let picked = "";
      outer: for (const fy of [0.5, 0.6, 0.4, 0.7, 0.3]) for (const fx of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
        await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await page.waitForTimeout(300);
        picked = (await tele()).selected; if (picked) break outer;
      }
      note("a-click-on-the-canvas-selects-a-design-part", `selected part: ${picked || "none"}`, !!picked);
      await dragOn(page, SEL, -130, 45); await wheelOn(page, SEL, -300, { times: 2 }); await page.waitForTimeout(1200);
      await openSettings();
      await panel.getByLabel("Visual preset", { exact: true }).selectOption("cobalt");
      await slide("Lighting intensity", "ArrowRight", 4);
      await panel.getByLabel("Background effect", { exact: true }).selectOption("storm");
      await slide("Weather intensity", "ArrowLeft", 3);
      const animate = panel.getByRole("checkbox", { name: "Animate storm sky" });
      if (await animate.isChecked()) await animate.click();
      await closeSettings(); await page.waitForTimeout(1500);
      const atRecord = await tele(), pixAtRecord = await px();
      note("the-design-is-in-a-changed-state-before-recording", `wireframe ${atRecord.mode}, roof ${atRecord.roof}, selected ${atRecord.selected}, camera ${atRecord.pos.map((n) => round(n, 2)).join(", ")}, look ${atRecord.appearance?.preset}/${atRecord.appearance?.environment}/${atRecord.appearance?.lighting}`,
        atRecord.mode === "wireframe" && atRecord.roof === "false" && atRecord.selected === picked && atRecord.appearance?.environment === "storm" && atRecord.appearance?.animateWeather === false);
      await shot(page, vp.name, "01-design-recorded-state.png", "The authored design before recording: a part selected, wireframe, roof off, orbited and zoomed, a storm look");

      // 2. Record with a note on the Render page.
      await goRenders();
      const target = (await page.locator('[data-testid="render-view-target"]').innerText().catch(() => "")).replace(/\s+/g, " ");
      const blocked = (await page.locator('[data-testid="record-blocked-reason"]').allInnerTexts()).join(" ");
      note("the-render-page-offers-to-record-the-design", `target line: "${target.slice(0, 140)}"; blocked: "${blocked.slice(0, 160)}"`, /authored design/.test(target) && !(await page.getByRole("button", { name: "Record camera", exact: true }).isDisabled()));
      await page.getByLabel("Snapshot note").fill(NOTE_TYPED);
      await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(800);
      const sel = (await page.locator("[data-snapshot-selection]").innerText().catch(() => "")).replace(/\s+/g, " ");
      note("the-record-keeps-the-selection-and-the-collapsed-note", sel || "no record shown", sel.includes(`Selected part: ${picked}`) && sel.includes(`Note: ${NOTE_KEPT}`));
      const cardText = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      const posShown = /position ([\-\d., ]+) .? zoom/.exec(cardText)?.[1] ?? "";
      note("the-record-keeps-the-camera-the-viewer-had", `shown: ${posShown}; viewer: ${atRecord.pos.map((n) => n.toFixed(2)).join(", ")}`, posShown.replace(/ /g, "") === atRecord.pos.map((n) => n.toFixed(2)).join(","));
      note("the-page-names-the-design-scene-and-where-it-is-kept", cardText.match(/Scene [^ ]+ .{0,60}/)?.[0] ?? cardText.slice(0, 120), /Scene designed/.test(cardText) && /saved with this project on this device/.test(cardText));
      const recorded = await views(), stored = await storedRecords();
      const designRecord = stored.find((r) => JSON.parse(r.key.slice("xray:model-view-record:v2:".length))[1] === "designed");
      note("the-record-keeps-the-model-revision-and-the-visual-settings", `saved scene ${recorded.saved?.sceneSha256?.slice(0, 16)} (canvas ${designScene?.slice(0, 16)}); saved look ${JSON.stringify(recorded.saved?.appearance)}`,
        recorded.saved?.documentId === "designed" && recorded.saved?.sceneSha256 === designScene && look(recorded.saved?.appearance) === look(atRecord.appearance));
      note("the-record-is-in-this-device-s-storage-under-the-design", `${stored.length} record(s): ${stored.map((r) => r.key.slice(26)).join(" | ").slice(0, 300)}`,
        !!designRecord && designRecord.value.selection === picked && designRecord.value.annotation === NOTE_KEPT && designRecord.value.sceneSha256 === designScene && look(designRecord.value.appearance) === look(atRecord.appearance));
      await page.locator("section", { hasText: "Model camera snapshot" }).first().scrollIntoViewIfNeeded();
      await shot(page, vp.name, "02-design-recorded-on-render-page.png", "Render page after Record camera: the authored design's record with its selection, note, scene and where it is kept");

      // 3. Change everything.
      await page.getByRole("button", { name: "Adjust Model camera" }).click(); await page.waitForTimeout(2000);
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await showDesign();
      await page.getByRole("button", { name: "Clear part selection" }).click().catch(() => {});
      await dragOn(page, SEL, 160, -50); await wheelOn(page, SEL, 300, { times: 3 });
      await openSettings();
      await panel.getByLabel("Visual preset", { exact: true }).selectOption("chrome");
      await slide("Lighting intensity", "ArrowLeft", 6);
      await panel.getByLabel("Background effect", { exact: true }).selectOption("daylight");
      await closeSettings(); await page.waitForTimeout(1200);
      const altered = await tele(), alteredViews = await views();
      note("everything-is-changed-after-recording", `camera ${altered.pos.map((n) => round(n, 2)).join(", ")}; selected "${altered.selected}"; look ${altered.appearance?.preset}/${altered.appearance?.environment}; record is export: ${alteredViews.exportIsRecord}`,
        !near(altered.pos, atRecord.pos, 0.5) && altered.selected !== picked && look(altered.appearance) !== look(atRecord.appearance) && alteredViews.exportIsRecord === false);
      await shot(page, vp.name, "03-design-changed.png", "The design after the record: camera, selection and look changed");

      // 4. Restore from the Render page, then export.
      await goRenders();
      const stillOffered = !(await page.getByRole("button", { name: "Restore camera in Model" }).isDisabled());
      const recordAgain = (await page.locator("[data-snapshot-selection]").innerText().catch(() => "")).replace(/\s+/g, " ");
      await page.locator("section", { hasText: "Model camera snapshot" }).first().scrollIntoViewIfNeeded();
      await shot(page, vp.name, "03b-render-page-before-restore.png", "Render page after the changes: the design's record is still offered");
      note("the-record-is-still-offered-after-the-changes", `Restore enabled: ${stillOffered}; record: "${recordAgain.slice(0, 160)}"`, stillOffered && recordAgain.includes(`Selected part: ${picked}`) && recordAgain.includes(`Note: ${NOTE_KEPT}`));
      await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
      await canvas().waitFor({ timeout: 90000 }); await page.waitForTimeout(3500); await scrollCanvasIntoView(page, SEL);
      const restored = await tele(), restoredViews = await views(), pixRestored = await px();
      note("restore-reopens-the-design", `scene ${restored.scene?.slice(0, 16)} (recorded ${designScene?.slice(0, 16)})`, restored.scene === designScene);
      note("restore-puts-the-camera-back", `position ${restored.pos.map((n) => round(n, 3)).join(", ")} vs ${atRecord.pos.map((n) => round(n, 3)).join(", ")}; zoom ${restored.zoom}`, near(restored.pos, atRecord.pos, 1e-3) && near(restored.target, atRecord.target, 1e-3) && Math.abs(restored.zoom - atRecord.zoom) < 1e-6);
      note("restore-puts-the-selection-and-display-options-back", `selected ${restored.selected}; mode ${restored.mode}; roof ${restored.roof}`, restored.selected === picked && restored.mode === "wireframe" && restored.roof === "false");
      note("restore-puts-every-visual-setting-back", JSON.stringify(restored.appearance), look(restored.appearance) === look(atRecord.appearance));
      note("the-restored-pixels-are-the-recorded-pixels", `image hash ${pixRestored.hash} vs recorded ${pixAtRecord.hash}; background ${pixRestored.bg.join(",")} vs ${pixAtRecord.bg.join(",")}`, pixRestored.hash === pixAtRecord.hash);
      note("the-restored-view-is-the-recorded-view-for-export", `record is export: ${restoredViews.exportIsRecord}`, restoredViews.exportIsRecord === true);
      await shot(page, vp.name, "04-design-restored.png", "After Restore camera in Model: the recorded camera, selection, options and look");
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: "Download model PNG", exact: true }).click()]);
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
      mkdirSync(join(packageDir, "exports", red ? `red-${tag}` : "green"), { recursive: true });
      const exportFile = `exports/${red ? `red-${tag}` : "green"}/${vp.name}-${download.suggestedFilename()}`;
      writeFileSync(join(packageDir, exportFile), bytes);
      evidence.exports.push({ viewport: vp.name, file: exportFile, bytes: bytes.length, sha256: sha(bytes), ...png });

      // 5. A reload: the record is read back from this device, the design is shown again, and Restore puts the same picture back.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000);
      const keptAfterReload = (await storedRecords()).filter((r) => JSON.parse(r.key.slice("xray:model-view-record:v2:".length))[1] === "designed").length;
      const againWords = await showDesignWithButton(page);
      await scrollCanvasIntoView(page, SEL);
      note("after-a-reload-the-design-is-shown-again-with-the-button", `pressed "${againWords}"; design records in storage: ${keptAfterReload}`, againWords === "Show my design" && keptAfterReload === 1);
      await goRenders();
      const afterReload = (await page.locator("[data-snapshot-selection]").innerText().catch(() => "")).replace(/\s+/g, " ");
      note("after-a-reload-the-record-is-still-there-with-its-selection-and-note", afterReload || "no record shown", afterReload.includes(`Selected part: ${picked}`) && afterReload.includes(`Note: ${NOTE_KEPT}`));
      await page.locator("section", { hasText: "Model camera snapshot" }).first().scrollIntoViewIfNeeded();
      await shot(page, vp.name, "05-design-record-after-reload.png", "Render page after a reload with the design shown again: the record with its selection and note");
      await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
      await canvas().waitFor({ timeout: 90000 }); await page.waitForTimeout(3500); await scrollCanvasIntoView(page, SEL);
      const again = await tele(), pixAgain = await px();
      note("restore-after-a-reload-puts-camera-selection-options-and-look-back", `position ${again.pos.map((n) => round(n, 3)).join(", ")}; selected ${again.selected}; mode ${again.mode}; roof ${again.roof}; look ${again.appearance?.environment}`,
        near(again.pos, atRecord.pos, 1e-3) && near(again.target, atRecord.target, 1e-3) && again.selected === picked && again.mode === "wireframe" && again.roof === "false" && look(again.appearance) === look(atRecord.appearance));
      note("after-a-reload-the-restored-pixels-are-still-the-recorded-pixels", `image hash ${pixAgain.hash} vs recorded ${pixAtRecord.hash}`, pixAgain.hash === pixAtRecord.hash);
      await shot(page, vp.name, "06-design-restored-after-reload.png", "The design after a reload and Restore camera in Model");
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
