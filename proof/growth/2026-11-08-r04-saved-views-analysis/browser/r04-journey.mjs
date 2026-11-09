// R-04 "Visibility by discipline and phase": "Saved views reproduce selected object sets."
// A synthetic design (six walls, a door, a window, two slabs and a roof, with layers and lifecycle tags) is restored through the real Restore control and
// looked at in two viewers: the Design workspace's own 3D view (filters by kind, layer and phase, kept per design revision on this device) and the Model
// viewer's "Show my design" (the same filters, kept with the view recorded on the Render page). After every change the canvas is read back from its pixels
// and compared with the object set the typed design implies, using the independent geometry in design-model.mjs (no app code): the object set is read from
// the picture, not from the app's own list or its saved record. The app's list, the on-screen controls and the stored record are read too, and must agree.
// Soft checks: a failed check is recorded and the journey goes on. `--expect-red=<break>` applies ONE deliberate source break, runs, requires exactly the
// predicted checks to fail and restores the source byte for byte (breaks.mjs).
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, openDrawing, SYNTHETIC_SVG, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { goToVisualise3D, showDesignWithButton } from "../../2026-10-25-r08-record-restore/browser/button-lib.mjs";
import { DESIGN, EDITED, expectedFacetKeys, expectedVisible } from "./design-model.mjs";
import { Reader, controlsState, entitiesOfParts, expectedControls, fmt, meanDiff, canvasInfo, pixelsAt, same, scrollTo, setHidden, settled, sha, storedFilters, storedViews, zoomIn } from "./r04-lib.mjs";
import { BREAKS, RED_PLAN, applyBreak, restoreBreak } from "./breaks.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const redName = args.find((a) => a.startsWith("--expect-red"))?.split("=")[1] ?? (args.includes("--expect-red") ? "facet-registry-off" : null);
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const sizes = only ? viewports.filter((v) => v.name.startsWith(only)) : viewports;
const outName = args.find((a) => a.startsWith("--out="))?.slice(6) ?? (redName ? `evidence-expect-red-${redName}` : "evidence-green");
const SOURCE_PATHS = ["src/studio/designedFacets.ts", "src/studio/architect/designedScene.ts", "src/studio/SourceBuildingViewer.tsx", "src/studio/modelVisibility.ts", "src/studio/modelViewSnapshot.ts", "src/studio/architect/Architect3D.tsx", "src/studio/RenderStudio.tsx", "src/studio/ModelVisibilityControls.tsx"];
const D = 'canvas[aria-label="Live architectural 3D model"]', M = ".building-canvas canvas";
const shotDir = join(packageDir, redName ? `runs-expect-red-${redName}` : "runs");
mkdirSync(shotDir, { recursive: true });
const git = (a) => { try { return execFileSync("git", a, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch { return null; } };
const fixtureBytes = (name) => readFileSync(join(packageDir, "fixture", name));
const evidence = { schema: "xray.r04.saved-views/v1", baseUrl, mode: redName ? `expect-red:${redName}` : "green", startedAt: new Date().toISOString(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" },
  fixtures: { "fixture/r04-design.json": sha(fixtureBytes("r04-design.json")), "fixture/r04-design-edited.json": sha(fixtureBytes("r04-design-edited.json")) },
  runs: [], screenshots: [], result: "RUNNING" };

const ZOOM_PRESSES = 2;
const sameCamera = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-4);
const KIND_KEYS = { design: expectedFacetKeys(DESIGN, "design").kind, model: expectedFacetKeys(DESIGN, "model").kind };
const allKeys = (design, viewer) => Object.values(expectedFacetKeys(design, viewer)).flat();

// ---------------------------------------------------------------------------------------------------------------------------------- recording
function makeRecorder(walk) {
  const short = walk.name.split("-")[0];
  return {
    check(stage, id, pass, text) { const full = `${stage}:${id}`; walk.checks.push({ id: full, pass: !!pass, text }); console.log(`  ${pass ? "ok  " : "FAIL"} ${short} ${full}  ${text}`); return !!pass; },
    observe(stage, id, data, says) { walk.observations.push({ id: `${stage}:${id}`, says, data }); console.log(`  obs  ${short} ${stage}:${id}  ${says}`); },
  };
}
async function shot(page, walk, name, { canvasSel = null, full = true } = {}) {
  if (redName && !(RED_PLAN[redName]?.shots ?? []).some((p) => name.startsWith(p))) return;
  const base = `${name}-${walk.name}`, dir = redName ? "runs-expect-red-" + redName : "runs";
  // 1. the 3D view in the page, centred (what the person sees of the model), and the canvas pixels alone
  if (canvasSel) await scrollTo(page, canvasSel);
  if (full) { const bytes = await page.screenshot({ path: join(shotDir, base + "-view.png"), fullPage: false }); evidence.screenshots.push({ file: `${dir}/${base}-view.png`, bytes: bytes.length, sha256: sha(bytes) }); }
  if (canvasSel) { const bytes = await page.locator(canvasSel).first().screenshot({ path: join(shotDir, base + "-canvas.png") }); evidence.screenshots.push({ file: `${dir}/${base}-canvas.png`, bytes: bytes.length, sha256: sha(bytes) }); }
  // 2. the filter controls in the page with as much of the 3D view as fits beside them (the Model viewer lists them above its canvas, the design workspace below)
  const controls = canvasSel === D ? '[data-testid="architect-model-visibility"]' : canvasSel === M ? '[data-testid="model-visibility"]' : null;
  if (controls && full) {
    await page.locator(controls).first().evaluate((el, atEnd) => el.scrollIntoView({ block: atEnd ? "end" : "start", behavior: "instant" }), canvasSel === D); await page.waitForTimeout(500);
    const bytes = await page.screenshot({ path: join(shotDir, base + "-controls.png"), fullPage: false }); evidence.screenshots.push({ file: `${dir}/${base}-controls.png`, bytes: bytes.length, sha256: sha(bytes) });
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------- driving the page
const gotoDesign = async (page) => {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
};
const waitDesignCanvas = (page) => page.waitForFunction((sel) => { const c = document.querySelector(sel); return c && c.dataset.projectRevision && Number(c.dataset.meshCount) > 3 && Number(c.dataset.frameCount) > 1; }, D, { timeout: 90000 });
async function restoreDesign(page, file) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).click()]);
  await chooser.setFiles({ name: file, mimeType: "application/json", buffer: fixtureBytes(file) });
  await page.getByRole("button", { name: "Confirm design change" }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Confirm design change" }).click();
  await waitDesignCanvas(page); await page.waitForTimeout(1500);
}
/** The 3D view as large as the layout allows with the keyboard on the divider (desktop only: on a tablet the 3D view sits under the plan), then zoomed with the + key. */
async function prepareDesignView(page) {
  const sep = page.getByRole("separator", { name: "Resize plan and 3D view" });
  if (await sep.isVisible().catch(() => false)) { await sep.focus(); for (let i = 0; i < 16; i++) await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(1200); }
  await zoomIn(page, D, ZOOM_PRESSES);
}
const reloadApp = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); };
const goRenders = async (page) => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.getByRole("button", { name: "Record camera", exact: true }).waitFor({ timeout: 30000 }); await page.waitForTimeout(800); };
/** Press Restore camera in Model if the page offers it; say so either way (a disabled button is a finding, not a reason to stop the journey). */
async function restoreView(page, rec, stage) {
  const button = page.getByRole("button", { name: "Restore camera in Model", exact: true }), enabled = await button.isEnabled();
  rec.check(stage, "restore-available", enabled, enabled ? "the Render page offers Restore camera in Model" : "Restore camera in Model is switched off: no recorded view is read");
  if (enabled) { await button.click(); await ensureAuthoredDesign(page); } else { await page.getByRole("button", { name: "Adjust Model camera", exact: true }).click(); await ensureAuthoredDesign(page); }
}
async function ensureAuthoredDesign(page) {
  const button = page.getByRole("button", { name: /^Authored design/ });
  if ((await button.count()) && (await button.first().getAttribute("aria-pressed")) !== "true") await button.first().click();
  await awaitModelCanvas(page);
}
/** The Render page's "Camera brief" card as a person reads it: its value ("Recorded" or "Not recorded") and its note. */
const cameraCard = (page) => page.evaluate(() => {
  const label = [...document.querySelectorAll(".kicker")].find((e) => /camera brief/i.test(e.textContent ?? ""));
  const card = label?.parentElement; return card ? { value: card.children[1]?.textContent?.trim() ?? null, note: card.children[2]?.getAttribute("title") ?? card.children[2]?.textContent?.trim() ?? null } : null;
});
const awaitModelCanvas = async (page) => { await page.locator(M).first().waitFor({ timeout: 90000 }); await page.waitForFunction((s) => Number(document.querySelector(s)?.dataset.frameCount ?? 0) > 2, M, { timeout: 60000 }); await page.waitForTimeout(1500); };

// ---------------------------------------------------------------------------------------------------------------------------------- reading a picture
async function take(page, reader) {
  await scrollTo(page, reader.sel);
  const info = await canvasInfo(page, reader.sel), { map } = reader.mapFor(info);
  return settled(page, reader.sel, map.idx);
}
/** Reference pictures: everything shown (the page as it is, nothing hidden), then everything hidden by clicking every kind off, then everything shown again. */
async function calibrate(page, reader, design, rec, stage, { expectClean = true } = {}) {
  const viewer = reader.viewer, kinds = KIND_KEYS[viewer];
  const controls = await controlsState(page), clean = Object.values(controls.facets).every((v) => v === "true") && controls.status === null;
  if (expectClean) rec.check(stage, "nothing-hidden-at-start", clean, `every filter on, no "hidden:" line (status ${controls.status})`);
  else { rec.observe(stage, "filters-at-start", { clean, status: controls.status, off: Object.entries(controls.facets).filter(([, v]) => v === "false").map(([k]) => k) }, clean ? "the viewer starts with every filter on" : `the viewer starts with filters still off: ${Object.entries(controls.facets).filter(([, v]) => v === "false").map(([k]) => k).join(", ")}`); await setHidden(page, []); }
  const f0 = await take(page, reader);
  await setHidden(page, kinds); const f1 = await take(page, reader);
  reader.setReference(f0.info, f0.rgb, f1.rgb);
  await setHidden(page, []); const f2 = await take(page, reader);
  const usable = reader.usable(), worst = usable.reduce((m, u) => (u.disc < m.disc ? u : m), usable[0]);
  rec.check(stage, "camera-model", usable.every((u) => u.disc >= 40), `the independent camera puts ${usable.length} objects where the picture has them: every object has at least 40 pixels that differ between shown and hidden (fewest: ${worst.id} ${worst.disc} of ${worst.inner}; ${usable.map((u) => `${u.id}:${u.disc}`).join(" ")})`);
  const ground = []; for (let p = 0; p < reader.ownerOf.length; p++) ground.push([f1.rgb[p * 3], f1.rgb[p * 3 + 1], f1.rgb[p * 3 + 2]]);
  const med = [0, 1, 2].map((c) => ground.map((g) => g[c]).sort((a, b) => a - b)[ground.length >> 1]);
  const far = ground.filter((g) => Math.abs(g[0] - med[0]) + Math.abs(g[1] - med[1]) + Math.abs(g[2] - med[2]) > 36).length;
  rec.check(stage, "hidden-is-ground", f1.info.ids.length === 0 && far / ground.length < 0.01, `with every kind off the app lists ${f1.info.ids.length} drawn ids and ${far} of ${ground.length} pixels where objects stand differ from the ground colour (${med.join(",")}) by more than 36`);
  const read2 = reader.read(f2.rgb, f2.info);
  rec.check(stage, "shown-again", sameCamera(f2.info.pos, f0.info.pos) && meanDiff(f2.rgb, f0.rgb) < 2.5 && same(read2.visible, reader.map.ids), `after switching every kind off and on again the picture is the first one (mean difference ${meanDiff(f2.rgb, f0.rgb).toFixed(2)} per channel, camera ${sameCamera(f2.info.pos, f0.info.pos) ? "unchanged" : "MOVED " + f0.info.pos.join() + " -> " + f2.info.pos.join()}) and every one of the ${reader.map.ids.length} objects reads as drawn (read as drawn: ${fmt(read2.visible)}; unreadable: ${fmt(read2.ambiguous)})`);
  return { f0, f1, f2 };
}
/** Compare what is on screen with what the typed design says should be. */
async function expectSet(page, reader, design, rec, stage, hidden, what, { store = null } = {}) {
  const viewer = reader.viewer, expected = expectedVisible(design, viewer, hidden), keys = allKeys(design, viewer);
  const frame = await take(page, reader), read = reader.read(frame.rgb, frame.info);
  rec.check(stage, "pixels", read.cameraMatches && read.ambiguous.length === 0 && same(read.visible, expected), `${what}: the picture shows ${fmt(read.visible)}; the typed design says ${fmt(expected)}${read.ambiguous.length ? "; unreadable: " + fmt(read.ambiguous) : ""}${read.cameraMatches ? "" : `; the camera is not the reference camera (now ${frame.info.pos.map((v) => v.toFixed(3)).join(",")} target ${frame.info.target.map((v) => v.toFixed(3)).join(",")}; reference ${reader.refInfo.pos.map((v) => v.toFixed(3)).join(",")} target ${reader.refInfo.target.map((v) => v.toFixed(3)).join(",")})`}`);
  const controls = await appAndControls(page, frame.info, design, viewer, rec, stage, hidden, store);
  void keys;
  return { frame, read, controls };
}
/** The viewer's own drawn list, the on-screen controls and (when given) the stored record: each must agree with the set the typed design implies. */
async function appAndControls(page, info, design, viewer, rec, stage, hidden, store) {
  const expected = expectedVisible(design, viewer, hidden), keys = allKeys(design, viewer);
  const appIds = viewer === "design" ? info.ids : (() => { const m = entitiesOfParts(design, info.ids); return m.unknown.length ? ["?" + m.unknown.join("+")] : m.entities; })();
  rec.check(stage, "app-ids", same(appIds, expected), `the viewer's own drawn list reads ${fmt(appIds)}`);
  const controls = await controlsState(page), want = expectedControls(keys, hidden);
  rec.check(stage, "controls", JSON.stringify(controls.facets) === JSON.stringify(want.facets) && controls.status === want.status, `controls: ${hidden.length ? hidden.map((k) => k).join(" + ") + " off" : "all on"}; status line "${controls.status}"`);
  if (store) rec.check(stage, "stored", await store(hidden), `the stored record holds exactly ${fmt(hidden)}`);
  return controls;
}
/**
 * For a picture whose camera has no reference yet (the Model viewer fits to the objects that are shown when it opens, so coming back to it after another page puts
 * the camera somewhere else): the picture of the state under test is taken first, its own references (everything shown, everything hidden, at this same camera) are
 * taken afterwards, and the picture is then read against them. Nothing about the state under test is trusted from the references: they only supply the two colours.
 */
async function expectSetNewCamera(page, sel, viewer, design, rec, stage, hidden, what) {
  const reader = new Reader({ viewer, design, sel });
  await scrollTo(page, sel);
  const info = await canvasInfo(page, sel), { map } = reader.mapFor(info), frame = await settled(page, sel, map.idx);
  const controls = await appAndControls(page, frame.info, design, viewer, rec, stage, hidden, null);
  await calibrate(page, reader, design, rec, `${stage}ref`, { expectClean: false });
  const read = reader.read(frame.rgb, frame.info), expected = expectedVisible(design, viewer, hidden);
  rec.check(stage, "pixels", read.cameraMatches && read.ambiguous.length === 0 && same(read.visible, expected), `${what}: the picture shows ${fmt(read.visible)}; the typed design says ${fmt(expected)}${read.ambiguous.length ? "; unreadable: " + fmt(read.ambiguous) : ""}${read.cameraMatches ? "" : "; the camera moved while the references were taken"}`);
  return { frame, read, controls };
}
const storeForDesign = (page) => async (hidden) => {
  const info = await canvasInfo(page, D), records = await storedFilters(page);
  const mine = records.filter((r) => r.value.projectId === info.projectId && String(r.value.revision) === info.rev);
  return mine.length === 1 && mine[0].value.schema === "xray.model-visibility/v1" && same(mine[0].value.visibility.hidden, hidden);
};
const storeForView = (page, getSha) => async (hidden) => {
  const views = await storedViews(page), designed = views.filter((v) => v.value.documentId === "designed");
  return designed.length === 1 && designed[0].value.schema === "xray.model-view/v5" && same(designed[0].value.visibility.hidden, hidden) && (!getSha || designed[0].value.sourceSha256 === getSha());
};

// ---------------------------------------------------------------------------------------------------------------------------------- the journey
async function walkOne(browser, vp) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], observations: [] };
  evidence.runs.push(walk);
  const rec = makeRecorder(walk);
  try {
    // ============================================================ setup: a drawing, then the synthetic design through the real Restore control
    await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);
    await gotoDesign(page);
    await restoreDesign(page, "r04-design.json");
    const header = await page.evaluate(() => document.body.innerText);
    rec.check("D0", "design-restored", /6 walls\s*.\s*2 openings\s*.\s*1 levels/.test(header) && header.includes("R-04 saved views fixture (synthetic)"), "the Design header names the restored synthetic design (6 walls, 2 openings)");
    await prepareDesignView(page);
    const dReader = new Reader({ viewer: "design", design: DESIGN, sel: D });
    await calibrate(page, dReader, DESIGN, rec, "D0");
    const dFacets = await controlsState(page);
    const wantFacets = expectedFacetKeys(DESIGN, "design");
    rec.check("D0", "facets-listed", ["kind", "layer", "phase"].every((g) => same(dFacets.groups[g] ?? [], wantFacets[g])), `Design workspace lists kinds ${fmt(dFacets.groups.kind ?? [])}; layers ${fmt(dFacets.groups.layer ?? [])}; phases ${fmt(dFacets.groups.phase ?? [])}`);
    await shot(page, walk, "D0-all-shown", { canvasSel: D });

    // ============================================================ D: the design workspace's own 3D view (filters kept per design revision on this device)
    const dStore = storeForDesign(page);
    const V1 = ["phase:proposed"], V2 = ["kind:slab", "layer:Brickwork"], V3 = ["phase:before", "phase:unassigned"];
    await setHidden(page, V1);
    await expectSet(page, dReader, DESIGN, rec, "D1", V1, "Proposed phase off (set 1)", { store: dStore });
    await shot(page, walk, "D1-proposed-off", { canvasSel: D });
    await setHidden(page, V2);
    await expectSet(page, dReader, DESIGN, rec, "D2", V2, "Slabs and layer Brickwork off (set 2), set 1 undone", { store: dStore });
    await shot(page, walk, "D2-slabs-brickwork-off", { canvasSel: D });
    // reload: the design and its filters come back from this device
    await reloadApp(page); await gotoDesign(page); await waitDesignCanvas(page); await page.waitForTimeout(1500); await prepareDesignView(page);
    await expectSet(page, dReader, DESIGN, rec, "D3", V2, "after a page reload, set 2", { store: dStore });
    await shot(page, walk, "D3-after-reload", { canvasSel: D });
    // navigation: leave the Design tab and come back
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1500);
    await gotoDesign(page); await waitDesignCanvas(page); await page.waitForTimeout(1500); await prepareDesignView(page);
    await expectSet(page, dReader, DESIGN, rec, "D4", V2, "after leaving the Design tab for Visualise and coming back, set 2", { store: dStore });
    // back to set 1 by clicking, and a third set that mixes two phases
    await setHidden(page, V1);
    await expectSet(page, dReader, DESIGN, rec, "D5", V1, "set 1 chosen again by clicking", { store: dStore });
    await setHidden(page, V3);
    await expectSet(page, dReader, DESIGN, rec, "D6", V3, "Before and Unassigned off (set 3)", { store: dStore });
    await shot(page, walk, "D6-before-unassigned-off", { canvasSel: D });
    await setHidden(page, V1);

    // ============================================================ M: the Model viewer, "Show my design", and the view recorded on the Render page
    await showDesignWithButton(page);
    const mReader = new Reader({ viewer: "model", design: DESIGN, sel: M });
    await scrollTo(page, M);
    await zoomIn(page, M, ZOOM_PRESSES);
    const mControls0 = await controlsState(page), wantM = expectedFacetKeys(DESIGN, "model");
    rec.check("M0", "facets-listed", ["kind", "layer", "phase"].every((g) => same(mControls0.groups[g] ?? [], wantM[g])), `Model viewer lists kinds ${fmt(mControls0.groups.kind ?? [])}; layers ${fmt(mControls0.groups.layer ?? [])}; phases ${fmt(mControls0.groups.phase ?? [])}`);
    rec.check("M0", "no-missing-label-sentences", !mControls0.noLayerSaid && !mControls0.noPhaseSaid, `the viewer no longer says "No discipline or layer labels are assigned" or "No alteration-phase tags are assigned" for this design`);
    const note = await page.getByTestId("designed-filters-note").innerText().catch(() => "");
    rec.check("M0", "filters-note", /Layer and phase filters come from the tags in your design/.test(note) && /recorded view/.test(note), `the viewer says what a recorded view keeps: "${note.slice(0, 160)}"`);
    await calibrate(page, mReader, DESIGN, rec, "M0");
    await shot(page, walk, "M0-model-all-shown", { canvasSel: M });
    let designSha = null;
    const sceneNow = async () => (await canvasInfo(page, M)).scene;
    // set 1 recorded
    await setHidden(page, V1);
    await expectSet(page, mReader, DESIGN, rec, "M1", V1, "Model viewer, Proposed phase off (set 1)");
    await goRenders(page);
    await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(800);
    const sv1 = await storedViews(page);
    designSha = sv1.find((v) => v.value.documentId === "designed")?.value.sourceSha256 ?? null;
    const card1 = await cameraCard(page);
    rec.check("M1", "recorded-says", card1?.value === "Recorded" && /Authored design/.test(card1.note ?? ""), `the Render page's Camera brief card says "${card1?.value}": ${(card1?.note ?? "").slice(0, 90)}`);
    rec.check("M1", "stored", await storeForView(page, () => designSha)(V1), `the stored view holds exactly ${fmt(V1)}, for the design digest ${designSha?.slice(0, 12)}`);
    const rawV1 = sv1.find((v) => v.value.documentId === "designed")?.raw ?? "";
    await shot(page, walk, "M1-recorded-render-page");
    // change the visible set (not recorded), then restore the recorded one from the Render page
    await page.getByRole("button", { name: "Adjust Model camera", exact: true }).click(); await ensureAuthoredDesign(page);
    await zoomIn(page, M, ZOOM_PRESSES); // coming back from the Render page the viewer starts from its first Fit again
    const V2m = ["kind:roof", "layer:Brickwork"];
    await setHidden(page, V2m);
    await expectSetNewCamera(page, M, "model", DESIGN, rec, "M2", V2m, "changed to Roof and layer Brickwork off (not recorded)");
    await shot(page, walk, "M2-changed-not-recorded", { canvasSel: M });
    await goRenders(page);
    await restoreView(page, rec, "M3");
    await expectSet(page, mReader, DESIGN, rec, "M3", V1, "Restore camera in Model brings set 1 back");
    await shot(page, walk, "M3-restored-set-1", { canvasSel: M });
    // navigation away from the whole Visualise area and back
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(1200);
    await goToVisualise3D(page); await ensureAuthoredDesign(page);
    await zoomIn(page, M, ZOOM_PRESSES);
    await expectSetNewCamera(page, M, "model", DESIGN, rec, "M4", V1, "after leaving Visualise for Takeoff and coming back");
    // reload: nothing is on screen until the design is shown again; the recorded view is read back from this device
    await reloadApp(page);
    await showDesignWithButton(page); await scrollTo(page, M);
    const afterReload = await controlsState(page), reloadInfo = await canvasInfo(page, M);
    rec.check("M5", "default-after-reload", Object.values(afterReload.facets).every((v) => v === "true") && same(entitiesOfParts(DESIGN, reloadInfo.ids).entities, mReader.map.ids), `showing the design again after a reload starts with everything shown (${entitiesOfParts(DESIGN, reloadInfo.ids).entities.length} objects, no filter on)`);
    await goRenders(page);
    const card5 = await cameraCard(page);
    rec.check("M5", "record-still-there", card5?.value === "Recorded" && (await storedViews(page)).find((v) => v.value.documentId === "designed")?.raw === rawV1, `after the reload the Camera brief card says "${card5?.value}" and the stored view is byte for byte the one recorded before the reload`);
    await restoreView(page, rec, "M5");
    await expectSet(page, mReader, DESIGN, rec, "M5", V1, "after a reload, Restore brings set 1 back");
    await shot(page, walk, "M5-restored-after-reload", { canvasSel: M });
    // a second view with a different set replaces the first (one recorded view per design)
    const V3m = ["layer:Face brick", "phase:before"];
    await setHidden(page, V3m);
    await expectSet(page, mReader, DESIGN, rec, "M6", V3m, "Face brick layer and Before phase off (set 3)");
    await goRenders(page);
    await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(800);
    const sv3 = await storedViews(page), designed3 = sv3.filter((v) => v.value.documentId === "designed");
    rec.check("M6", "stored", await storeForView(page, () => designSha)(V3m), `the stored view now holds exactly ${fmt(V3m)}; ${designed3.length} recorded view for the design`);
    rec.check("M6", "replaces", designed3.length === 1 && designed3[0].raw !== rawV1, "recording set 3 replaced set 1: one record, different bytes (the app keeps one recorded view per design)");
    await page.getByRole("button", { name: "Adjust Model camera", exact: true }).click(); await ensureAuthoredDesign(page);
    await setHidden(page, []);
    await goRenders(page);
    await restoreView(page, rec, "M7");
    await expectSet(page, mReader, DESIGN, rec, "M7", V3m, "set 3 restored after showing everything");
    await shot(page, walk, "M7-restored-set-3", { canvasSel: M });

    // ============================================================ B: a project backup (Project > Backups), read as the file it is
    await page.getByRole("button", { name: "Project", exact: true }).click();
    await page.getByRole("button", { name: "Backups", exact: true }).click();
    await page.getByRole("heading", { name: /Project backups/ }).waitFor();
    await page.getByLabel("Backup name").fill("R-04 synthetic saved views");
    await page.getByRole("button", { name: "Save project backup" }).click(); await page.waitForTimeout(2500);
    const item = page.locator(".backup-item").filter({ hasText: "R-04 synthetic saved views" });
    const [download] = await Promise.all([page.waitForEvent("download"), item.getByRole("button", { name: "Download", exact: true }).click()]);
    mkdirSync(join(packageDir, "exports"), { recursive: true });
    const backupPath = join(packageDir, "exports", `project-backup-${redName ?? "green"}-${vp.name}.json`);
    await download.saveAs(backupPath);
    const backupText = readFileSync(backupPath, "utf8"), backup = JSON.parse(backupText);
    const bundled = backup.records?.modelViews ? JSON.parse(backup.records.modelViews) : [], bundledDesign = bundled.some((raw) => { try { return JSON.parse(raw).documentId === "designed"; } catch { return false; } });
    const architecture = backup.records?.architecture ? JSON.parse(backup.records.architecture) : null;
    evidence.screenshots.push({ file: `exports/project-backup-${redName ?? "green"}-${vp.name}.json`, bytes: Buffer.byteLength(backupText), sha256: sha(backupText) });
    rec.check("B1", "backup-carries-the-design", !!architecture && architecture.walls?.length === 6 && architecture.name === DESIGN.name, `the backup file holds the design (${architecture?.walls?.length} walls, "${architecture?.name}")`);
    rec.observe("B1", "backup-and-saved-views", { format: backup.format, modelViews: bundled.length, designViewInBackup: bundledDesign, designFilterRecordsInBackup: backupText.includes("xray.model-visibility"), architectureRevision: architecture?.revision }, `a project backup made with a recorded design view on the device holds ${bundled.length} recorded view(s) (${bundledDesign ? "including" : "none of them is"} the authored design's) and ${backupText.includes("xray.model-visibility") ? "includes" : "no"} design workspace filter record`);
    // the backup library is a dialog: close it as a person would, then go back to Design
    await page.keyboard.press("Escape"); await page.waitForTimeout(800);
    if (await page.getByRole("heading", { name: /Project backups/ }).isVisible().catch(() => false)) await page.getByRole("button", { name: /^Close/ }).first().click();
    await page.getByRole("heading", { name: /Project backups/ }).waitFor({ state: "hidden", timeout: 10000 });

    // ============================================================ E: an edit that deletes one object and adds another
    const beforeEdit = { filters: await storedFilters(page), views: await storedViews(page) };
    await gotoDesign(page); await waitDesignCanvas(page);
    const revBefore = (await canvasInfo(page, D)).rev;
    await restoreDesign(page, "r04-design-edited.json");
    const afterInfo = await canvasInfo(page, D);
    await prepareDesignView(page);
    const eReader = new Reader({ viewer: "design", design: EDITED, sel: D });
    const dState = await controlsState(page);
    walk.observations.push({ id: "E1:design-filters-after-edit", says: "what the Design workspace's filters do when the design is edited", data: { revisionBefore: revBefore, revisionAfter: afterInfo.rev, statusLine: dState.status, hiddenFacets: Object.entries(dState.facets).filter(([, v]) => v === "false").map(([k]) => k), storedFilterKeysBefore: beforeEdit.filters.map((f) => f.key), storedFilterKeysAfter: (await storedFilters(page)).map((f) => f.key), savedLine: await page.getByTestId("architect-visibility-saved").innerText().catch(() => null) } });
    console.log(`  obs  ${vp.name.split("-")[0]} E1:design-filters-after-edit  revision ${revBefore} -> ${afterInfo.rev}; status line ${dState.status}; hidden facets ${Object.entries(dState.facets).filter(([, v]) => v === "false").length}`);
    rec.check("E1", "revision-moved", Number(afterInfo.rev) > Number(revBefore), `the edit made a new design revision (${revBefore} -> ${afterInfo.rev})`);
    await calibrate(page, eReader, EDITED, rec, "E1", { expectClean: false });
    // wall D is gone and wall G is there: the old wall D pixels (found with the OLD design at this camera) show ground, wall G's pixels show wall G
    const oldReader = new Reader({ viewer: "design", design: DESIGN, sel: D });
    const info = await canvasInfo(page, D), { map: oldMap } = oldReader.mapFor(info);
    const dIndex = oldMap.ids.indexOf("wall-d"), dPix = [], dFrame = await take(page, eReader), dGround = eReader.ref.hidden;
    // wall D's old pixels that nothing in the edited design covers (the edited design's own owner map says so)
    for (let k = 0; k < oldMap.owner.length; k++) if (oldMap.owner[k] === dIndex && oldMap.inner[k] && eReader.map.owner[k] === -1) dPix.push(k);
    const dRgb = dPix.length ? await pixelsAt(page, D, dPix) : new Uint8Array(0);
    const med = [0, 1, 2].map((c) => { const v = []; for (let p = 0; p < dGround.length / 3; p++) v.push(dGround[p * 3 + c]); return v.sort((a, b) => a - b)[v.length >> 1]; });
    let groundLike = 0; for (let p = 0; p < dPix.length; p++) if (Math.abs(dRgb[p * 3] - med[0]) + Math.abs(dRgb[p * 3 + 1] - med[1]) + Math.abs(dRgb[p * 3 + 2] - med[2]) <= 45) groundLike++;
    rec.check("E1", "deleted-object-gone", dPix.length > 100 && groundLike / dPix.length >= 0.9, `the ${dPix.length} pixels where wall D stood now look like the ground (${groundLike} of ${dPix.length})`);
    const gUsable = eReader.usable().find((u) => u.id === "wall-g");
    rec.check("E1", "added-object-shown", !!gUsable && gUsable.disc >= 40 && same(eReader.read(dFrame.rgb, dFrame.info).visible, eReader.map.ids), `wall G is drawn where the edited design puts it (${gUsable?.disc} separable pixels) and all ${eReader.map.ids.length} objects of the edited design read as drawn`);
    await shot(page, walk, "E1-design-after-edit", { canvasSel: D });
    // the Model viewer shows the latest design; what became of the recorded view
    await goToVisualise3D(page);
    const buttonWords = await page.getByTestId("show-design-in-viewer").innerText().catch(() => "");
    rec.check("E2", "offers-latest", /Show my latest design/.test(buttonWords), `after the edit Visualise offers "${buttonWords.trim()}"`);
    await showDesignWithButton(page); await scrollTo(page, M); await zoomIn(page, M, ZOOM_PRESSES);
    const emReader = new Reader({ viewer: "model", design: EDITED, sel: M });
    await calibrate(page, emReader, EDITED, rec, "E2", { expectClean: false });
    const shownFacets = await controlsState(page);
    await goRenders(page);
    const renderText = (await page.locator("body").innerText()).replace(/\s+/g, " "), cardE = await cameraCard(page);
    const restoreOn = await page.getByRole("button", { name: "Restore camera in Model", exact: true }).isEnabled();
    const afterViews = await storedViews(page);
    rec.check("E2", "no-stale-view-offered", cardE?.value === "Not recorded" && !restoreOn && afterViews.filter((v) => v.value.documentId === "designed").length === 0, `after the edit the Camera brief card says "${cardE?.value}", Restore camera in Model is ${restoreOn ? "ON" : "off"} and the earlier view is no longer stored: an old view is never applied to the changed design`);
    walk.observations.push({ id: "E2:model-view-after-edit", says: "what became of the recorded view when the design was edited", data: { cameraCard: cardE, restoreEnabled: restoreOn, storedViewsBefore:beforeEdit.views.map((v) => v.value.documentId + ":" + v.value.sourceSha256.slice(0, 12) + ":" + JSON.stringify(v.value.visibility.hidden)), storedViewsAfter: afterViews.map((v) => v.value.documentId + ":" + v.value.sourceSha256.slice(0, 12)), explanationOnPage: /earlier version|removed because|design changed|no longer/i.test(renderText) } });
    console.log(`  obs  ${vp.name.split("-")[0]} E2:model-view-after-edit  Camera brief card "${cardE?.value}"; explanation on the page: ${/earlier version|removed because|design changed|no longer/i.test(renderText) ? "yes" : "none"}; stored designed views ${afterViews.filter((v) => v.value.documentId === "designed").length}; facets listed ${Object.keys(shownFacets.facets).length}`);
    await shot(page, walk, "E2-render-page-after-edit");
    walk.errors = errors;
    rec.check("Z", "no-browser-errors", errors.length === 0, errors.length ? errors.slice(0, 3).join(" | ") : "no page errors and no console errors");
  } catch (error) {
    rec.check("Z", "journey-completed", false, `the journey stopped: ${String(error?.message ?? error).split("\n")[0].slice(0, 300)}`);
    try { await page.screenshot({ path: join(shotDir, `stopped-${walk.name}.png`) }); } catch { /* the page may be gone */ }
  } finally { await context.close(); }
}

// ---------------------------------------------------------------------------------------------------------------------------------- run
let browser = null, failure = null, planFailures = null;
try {
  if (redName) {
    if (!BREAKS[redName]) throw Error(`unknown break ${redName}; one of ${Object.keys(BREAKS).join(", ")}`);
    const dirty = git(["status", "--porcelain", "--", "src"]);
    if (dirty) throw Error(`refusing to start an expected-red run with source changes: ${dirty}`);
    applyBreak(repoRoot, redName);
  }
  browser = await chromium.launch({ headless: true });
  for (const vp of sizes) await walkOne(browser, vp);
} catch (error) { failure = error; console.error("RUN FAILED:", error?.message ?? error); }
finally {
  if (browser) await browser.close();
  if (redName) { const r = restoreBreak(repoRoot, redName); evidence.restore = r; console.log(`source restored: ${r.identical ? "bytes identical" : "NOT IDENTICAL"}; git diff -- src is ${r.diffEmpty ? "empty" : "NOT empty"}`); }
}
evidence.finishedAt = new Date().toISOString();
const failed = evidence.runs.map((w) => ({ viewport: w.name, failed: w.checks.filter((c) => !c.pass).map((c) => c.id) }));
evidence.summary = evidence.runs.map((w) => ({ viewport: w.name, checks: w.checks.length, passed: w.checks.filter((c) => c.pass).length, failed: w.checks.filter((c) => !c.pass).length }));
if (redName) {
  const plan = RED_PLAN[redName], verdicts = [];
  for (const f of failed) {
    const must = plan.must, either = plan.either ?? [];
    const missing = must.filter((id) => !f.failed.includes(id)), unpredicted = f.failed.filter((id) => !must.includes(id) && !either.includes(id));
    verdicts.push({ viewport: f.viewport, failed: f.failed.length, missing, unpredicted, exact: missing.length === 0 && unpredicted.length === 0 });
    console.log(`${f.viewport}: ${f.failed.length} failed; predicted-but-green ${missing.length ? missing.join(", ") : "none"}; unpredicted ${unpredicted.length ? unpredicted.join(", ") : "none"}`);
  }
  evidence.redPlan = plan; evidence.verdicts = verdicts;
  evidence.result = !failure && verdicts.length === sizes.length && verdicts.every((v) => v.exact) && evidence.restore?.identical && evidence.restore?.diffEmpty ? "PASS (expected red reproduced exactly)" : "FAIL";
} else {
  evidence.result = !failure && failed.every((f) => f.failed.length === 0) && evidence.runs.length === sizes.length && !evidence.source.changes ? "PASS" : "FAIL";
}
writeFileSync(join(packageDir, `${outName}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`R04 ${evidence.mode}: ${evidence.result}; ${evidence.summary.map((s) => `${s.viewport} ${s.passed}/${s.checks}`).join("; ")}`);
process.exitCode = evidence.result.startsWith("PASS") ? 0 : 1;
