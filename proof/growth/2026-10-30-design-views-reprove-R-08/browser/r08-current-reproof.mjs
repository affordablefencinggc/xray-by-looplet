// R-08 Viewpoint snapshots: "Snapshot retains camera, selection, model revision and annotation."  And R-07 (the export half): "Export matches saved camera and
// material settings."  The bundled Ruffles sample reconstruction (the only source-matched model the app ships), walked at desktop 1280x800 and tablet 834x1112:
// a part is selected with a real click, the display options and camera are changed with real input, the view is recorded with a note on the Render page,
// everything is then changed, the recorded view is restored from the Render page, the page is reloaded and the view restored again, a PNG is exported
// and compared with the picture the canvas showed when the view was recorded, and a different source drawing shows no record (the first drawing's record stays stored: data-loss follow-up in 2026-10-26-r08-data-loss).
// The canvas's own telemetry (data-camera-position, data-camera-target, data-camera-zoom, data-selected-part, data-display-mode) is read, never set.
//   node r08-record-restore.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, modelPixels, openDrawing, openRuffles, repoRootOf, scrollCanvasIntoView, sha, shotWriter, viewports, wheelOn, SYNTHETIC_PDF } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const viewportFilter = process.argv.find((a) => a.startsWith("--viewport="))?.slice(11);
const selectedViewports = viewports.filter((v) => !viewportFilter || v.name === viewportFilter);
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6) || viewportFilter || "both";
const resultPath = join(import.meta.dirname, red ? "r08-current-red-" + tag + ".json" : "r08-current-green.json");
const evidence = makeEvidence({ schema: "xray.r08.record-restore/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { "ruffles source.pdf (bundled sample)": "public/models/ruffles/source.pdf", "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF },
  sourcePaths: ["src/studio/modelViewSnapshot.ts", "src/studio/RenderStudio.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/modelViewSnapshot.test.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const NOTE_TYPED = "  Check   the north   corner ", NOTE_KEPT = "Check the north corner";
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const near = (a, b, eps) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= eps);
const SEL = ".building-canvas canvas";

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of selectedViewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "Ruffles sample reconstruction (Visualise > Prepared reconstruction)", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      let sel = await openRuffles(page, repoRoot);
      const canvas = () => page.locator(SEL).first();
      const tele = () => canvas().evaluate((c) => ({ pos: c.dataset.cameraPosition.split(",").map(Number), target: c.dataset.cameraTarget.split(",").map(Number), zoom: Number(c.dataset.cameraZoom), selected: c.dataset.selectedPart ?? "", mode: c.dataset.displayMode, roof: c.dataset.roof, scene: c.dataset.sceneSha256, projection: c.dataset.projection }));
      const px = () => modelPixels(page, SEL, { tolerance: 120 });
      const goRenders = async () => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.waitForTimeout(1500); };
      const goModel = async () => { await page.getByRole("button", { name: "Adjust Model camera" }).click(); await page.waitForTimeout(2500); };
      await scrollCanvasIntoView(page, SEL);

      // 1. Part, display options and camera, all by real input.
      const box = await canvas().boundingBox(); let picked = "";
      outer: for (const fy of [0.5, 0.6, 0.4, 0.7, 0.3]) for (const fx of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
        await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await page.waitForTimeout(300);
        picked = (await tele()).selected; if (picked) break outer;
      }
      note("a-click-on-the-canvas-selects-a-part", `selected part: ${picked || "none"}`, !!picked);
      await page.getByRole("button", { name: "Wireframe", exact: true }).click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /^Roof/ }).first().click(); await page.waitForTimeout(600);
      await dragOn(page, SEL, -130, 45); await wheelOn(page, SEL, -300, { times: 2 }); await page.waitForTimeout(1200);
      // A material (appearance) setting: the next Visual settings preset changes the background and the line colour of the canvas.
      const bgBefore = (await px()).bg;
      await page.getByRole("button", { name: "Visual settings", exact: true }).click(); await page.waitForTimeout(800);
      await page.locator("button", { hasText: "Next preset" }).first().click(); await page.waitForTimeout(1000);
      await page.getByRole("button", { name: "Close visual settings" }).click(); await page.waitForTimeout(600);
      const atRecord = await tele(), pixAtRecord = await px();
      note("a-visual-preset-was-changed-before-recording", `canvas background ${bgBefore.join(",")} -> ${pixAtRecord.bg.join(",")}`, bgBefore.some((v, i) => Math.abs(v - pixAtRecord.bg[i]) > 12));
      note("the-model-is-in-a-changed-state-before-recording", `wireframe ${atRecord.mode}, roof ${atRecord.roof}, selected ${atRecord.selected}, camera ${atRecord.pos.map((n) => round(n, 2)).join(", ")}`, atRecord.mode === "wireframe" && atRecord.roof === "false" && atRecord.selected === picked);
      await shot(page, vp.name, "01-recorded-state-in-model.png", "Model before recording: a part selected, wireframe on, roof off, orbited and zoomed");

      // 2. Record with a note on the Render page.
      await goRenders();
      await page.getByLabel("Snapshot note").fill(NOTE_TYPED);
      await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(800);
      const panel = (await page.locator("[data-snapshot-selection]").innerText()).replace(/\s+/g, " ");
      note("the-record-keeps-the-selection-and-the-collapsed-note", panel, panel.includes(`Selected part: ${picked}`) && panel.includes(`Note: ${NOTE_KEPT}`));
      const cardText = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      const posShown = /position ([\-\d., ]+) .? zoom/.exec(cardText)?.[1] ?? "";
      note("the-record-keeps-the-camera-the-viewer-had", `shown: ${posShown}; viewer: ${atRecord.pos.map((n) => n.toFixed(2)).join(", ")}`, posShown.replace(/ /g, "") === atRecord.pos.map((n) => n.toFixed(2)).join(","));
      note("the-record-names-its-model-revision", cardText.match(/Scene [^ ]+/)?.[0] ?? cardText.slice(0, 100), /Scene ruffles/.test(cardText));
      note("the-page-says-where-the-record-is-kept", cardText.match(/(saved with this project on this device|session snapshot, not saved)/)?.[0] ?? "no wording", /saved with this project on this device/.test(cardText));
      const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record")));
      note("the-record-is-in-this-device-s-storage", keys.join(", "), keys.length === 1);
      await shot(page, vp.name, "02-recorded-on-the-render-page.png", "Render page after Record camera: selection, note, scene and where it is kept");

      // 3. Change everything, then restore from the Render page.
      await goModel();
      await page.getByRole("button", { name: /^Prepared reconstruction/ }).click().catch(() => {});
      await canvas().waitFor({ timeout: 90000 }); await page.waitForTimeout(3500); await scrollCanvasIntoView(page, SEL);
      await page.getByRole("button", { name: "Clear part selection" }).click().catch(() => {});
      await dragOn(page, SEL, 160, -50); await wheelOn(page, SEL, 300, { times: 3 }); await page.waitForTimeout(1200);
      const altered = await tele();
      note("everything-is-changed-after-recording", `camera ${altered.pos.map((n) => round(n, 2)).join(", ")}; selected "${altered.selected}"; mode ${altered.mode}`, !near(altered.pos, atRecord.pos, 0.5) && altered.selected !== picked);
      await goRenders();
      await shot(page, vp.name, "03-restore-button-on-the-render-page.png", "Render page with the recorded view and the Restore camera in Model button");
      await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
      await canvas().waitFor({ timeout: 90000 }); await page.waitForTimeout(3500); await scrollCanvasIntoView(page, SEL);
      const restored = await tele();
      note("restore-reopens-the-recorded-model", `scene ${restored.scene?.slice(0, 12)} (recorded ${atRecord.scene?.slice(0, 12)})`, restored.scene === atRecord.scene);
      note("restore-puts-the-camera-back", `position ${restored.pos.map((n) => round(n, 3)).join(", ")} vs ${atRecord.pos.map((n) => round(n, 3)).join(", ")}; target ${restored.target.map((n) => round(n, 3)).join(", ")}; zoom ${restored.zoom}`, near(restored.pos, atRecord.pos, 1e-3) && near(restored.target, atRecord.target, 1e-3) && Math.abs(restored.zoom - atRecord.zoom) < 1e-6);
      note("restore-puts-the-selection-and-display-options-back", `selected ${restored.selected}; mode ${restored.mode}; roof ${restored.roof}`, restored.selected === picked && restored.mode === "wireframe" && restored.roof === "false");
      const pixRestored = await px();
      note("the-restored-picture-is-the-recorded-picture", `model box ${pixRestored.box.x0},${pixRestored.box.y0}-${pixRestored.box.x1},${pixRestored.box.y1} vs ${pixAtRecord.box.x0},${pixAtRecord.box.y0}-${pixAtRecord.box.x1},${pixAtRecord.box.y1}`, Math.abs(pixRestored.box.x0 - pixAtRecord.box.x0) <= 2 && Math.abs(pixRestored.box.y0 - pixAtRecord.box.y0) <= 2 && Math.abs(pixRestored.box.x1 - pixAtRecord.box.x1) <= 2 && Math.abs(pixRestored.box.y1 - pixAtRecord.box.y1) <= 2);
      note("the-restored-pixels-are-the-recorded-pixels-with-the-same-materials", `image hash ${pixRestored.hash} vs recorded ${pixAtRecord.hash}; background ${pixRestored.bg.join(",")} vs ${pixAtRecord.bg.join(",")}`, pixRestored.hash === pixAtRecord.hash && pixRestored.bg.every((v, i) => Math.abs(v - pixAtRecord.bg[i]) <= 2));
      await shot(page, vp.name, "04-restored-in-model.png", "Model after Restore camera in Model: the recorded camera, selection and display options");

      // 4. Export (R-07): the PNG made now is the saved view, compared with the picture at record time.
      const live = await px();
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: "Download model PNG" }).click()]);
      const bytes = readFileSync(await download.path());
      const decoded = await page.evaluate(async ({ b64, rows }) => {
        const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
        const o = document.createElement("canvas"); o.width = img.naturalWidth; o.height = img.naturalHeight; const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, o.width, rows).data, w = o.width, px = (i, j) => { const k = (j * w + i) * 4; return [d[k], d[k + 1], d[k + 2]]; };
        const c = [px(2, 2), px(w - 3, 2), px(2, rows - 3), px(w - 3, rows - 3)], bg = [0, 1, 2].map((ch) => Math.round(c.reduce((a, p) => a + p[ch], 0) / 4));
        let x0 = w, y0 = rows, x1 = -1, y1 = -1; for (let j = 0; j < rows; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; if (Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]) > 120) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; } }
        return { w: o.width, h: o.height, bg, box: x1 < 0 ? null : { x0, y0, x1, y1 } };
      }, { b64: bytes.toString("base64"), rows: live.h });
      note("the-exported-png-is-a-png-of-the-canvas-size", `${download.suggestedFilename()}: ${decoded.w}x${decoded.h} (canvas ${live.w}x${live.h}); signature ${bytes.subarray(0, 4).toString("hex")}`, bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" && decoded.w === live.w && decoded.h >= live.h);
      const same = !!decoded.box && Math.abs(decoded.box.x0 - pixAtRecord.box.x0) <= 2 && Math.abs(decoded.box.y0 - pixAtRecord.box.y0) <= 2 && Math.abs(decoded.box.x1 - pixAtRecord.box.x1) <= 2 && Math.abs(decoded.box.y1 - pixAtRecord.box.y1) <= 2;
      note("the-export-matches-the-saved-camera-not-the-live-one", `PNG model box ${decoded.box?.x0},${decoded.box?.y0}-${decoded.box?.x1},${decoded.box?.y1}; recorded ${pixAtRecord.box.x0},${pixAtRecord.box.y0}-${pixAtRecord.box.x1},${pixAtRecord.box.y1}; the live canvas before the restore had centre ${round(altered.pos[0], 1)},${round(altered.pos[1], 1)},${round(altered.pos[2], 1)}`, same);
      note("the-export-carries-the-saved-material-settings", `PNG background ${decoded.bg.join(",")}; recorded canvas background ${pixAtRecord.bg.join(",")}`, decoded.bg.every((v, i) => Math.abs(v - pixAtRecord.bg[i]) <= 3));
      mkdirSync(join(packageDir, "exports", vp.name), { recursive: true }); writeFileSync(join(packageDir, "exports", vp.name, download.suggestedFilename()), bytes);
      evidence.exports.push({ kind: "The PNG exported after Restore camera in Model", file: `exports/${vp.name}/${download.suggestedFilename()}`, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });

      // 5. A reload: the record is read back from this device, and Restore still works on a fresh viewer.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(3000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200);
      await goRenders();
      const afterReload = (await page.locator("[data-snapshot-selection]").innerText().catch(() => "")).replace(/\s+/g, " ");
      note("after-a-reload-the-record-is-still-there-with-its-selection-and-note", afterReload || "no record shown", afterReload.includes(`Selected part: ${picked}`) && afterReload.includes(`Note: ${NOTE_KEPT}`));
      await shot(page, vp.name, "05-record-after-reload.png", "Render page after a reload: the recorded view with its selection and note");
      await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
      await canvas().waitFor({ timeout: 90000 }); await page.waitForTimeout(3500); await scrollCanvasIntoView(page, SEL);
      const afterReloadRestore = await tele();
      note("restore-after-a-reload-puts-the-camera-back", `position ${afterReloadRestore.pos.map((n) => round(n, 3)).join(", ")} vs ${atRecord.pos.map((n) => round(n, 3)).join(", ")}`, near(afterReloadRestore.pos, atRecord.pos, 1e-3) && near(afterReloadRestore.target, atRecord.target, 1e-3));
      note("restore-after-a-reload-puts-the-selection-and-options-back", `selected ${afterReloadRestore.selected}; mode ${afterReloadRestore.mode}; roof ${afterReloadRestore.roof}`, afterReloadRestore.selected === picked && afterReloadRestore.mode === "wireframe" && afterReloadRestore.roof === "false");
      const pixAfterReload = await px();
      note("after-a-reload-the-restored-pixels-are-still-the-recorded-pixels", `image hash ${pixAfterReload.hash} vs recorded ${pixAtRecord.hash}`, pixAfterReload.hash === pixAtRecord.hash);
      await shot(page, vp.name, "06-restored-after-reload.png", "Model after a reload and Restore camera in Model");

      // 6. A different source drawing: the record is not offered for it, and the first drawing's record stays in storage.
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(1200);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add drawing", exact: true }).click()]);
      await chooser.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, SYNTHETIC_PDF)) }); await page.waitForTimeout(4000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1000);
      await goRenders();
      const other = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      note("a-different-source-has-no-recorded-view", other.slice(0, 160), /No camera recorded|UNAVAILABLE/.test(other) && !other.includes(NOTE_KEPT));
      const restoreDisabled = await page.getByRole("button", { name: "Restore camera in Model" }).isDisabled();
      note("restore-is-off-for-a-different-source", `disabled: ${restoreDisabled}`, restoreDisabled);
      const keysAfter = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record")));
      note("the-first-drawings-record-stays-in-storage", `keys now: ${keysAfter.length}`, keysAfter.length === 1);
      await shot(page, vp.name, "07-different-source-no-record.png", "Render page for a different source drawing: no recorded view");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `R-08 red run failed as expected: ${evidence.failure}` : "R-08 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`R-08 PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
