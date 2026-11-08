// R-04 "Visibility by discipline and phase": "Saved views reproduce selected object sets." On the models of a DRAWING (the automatic plan trace and the generated wall framing),
// read from the pixels the 3D canvas drew, not from the app's own record: a set hidden with the chips (real clicks), Record camera on the Render page, the set changed and the camera moved,
// Restore camera in Model: the picture is the recorded one again (same pixels, same camera), the chips and the viewer's own list agree, the PNG export is that picture plus the note,
// the same after a RELOAD between recording and restoring, and a second recorded set replaces the first.
//   node r04-drawing-sets-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone] [--mode=framing|plan-trace]
// Pictures are compared as counts of pixels that differ by more than 8 in any channel: "same" is at most 20 pixels, "different" is at least 200.
// phone 390x844 is a look only (checks recorded as observations).
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, dragOn, makeEvidence, repoRootOf, scrollCanvasIntoView, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { readPng } from "../../2026-11-06-r14-export-a11y/browser/png-tools.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag=")) ?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const onlyMode = args.find((a) => a.startsWith("--mode="))?.slice(7);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const SEL = "section.live-wireframe canvas";
const NOTE_A = "R-04 set A note: north corner", NOTE_B = "R-04 set B note: second set";
const SAME_MAX = 20, DIFFERENT_MIN = 200, CHANNEL = 8;
const shotDir = join(packageDir, "runs", tag), exportDir = join(packageDir, "exports", tag);
mkdirSync(shotDir, { recursive: true }); mkdirSync(exportDir, { recursive: true });
const MODES = [
  { id: "framing", file: join(repoRoot, "proof/growth/2026-10-30-framing-junction-studs/fixture/Synthetic-Junction-Inside-90.pdf"), name: "Synthetic-Junction-Inside-90.pdf", kicker: "Generated wall framing", scene: "trace-framing" },
  { id: "plan-trace", file: join(repoRoot, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf"), name: "Synthetic-Printed-Scale-Plan.pdf", kicker: "Automatic plan trace", scene: "plan-trace" },
];
const f = (v, n = 4) => (Number.isFinite(v) ? v.toFixed(n) : String(v));
const gap = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// ------------------------------------------------------------------ reading the page
const canvasPixels = (page) => page.evaluate((sel) => {
  const c = document.querySelector(sel), o = document.createElement("canvas"); o.width = c.width; o.height = c.height;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data; let bin = ""; for (let i = 0; i < d.length; i += 0x8000) bin += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000));
  return { w: c.width, h: c.height, b64: btoa(bin) };
}, SEL).then((r) => ({ w: r.w, h: r.h, rgba: new Uint8Array(Buffer.from(r.b64, "base64")) }));
/** The picture once it has stopped changing (two identical readings in a row). */
async function snap(page) {
  await page.waitForTimeout(500);
  let prev = await canvasPixels(page);
  for (let i = 0; i < 14; i++) { await page.waitForTimeout(350); const next = await canvasPixels(page); if (next.w === prev.w && next.h === prev.h && Buffer.compare(Buffer.from(next.rgba), Buffer.from(prev.rgba)) === 0) return next; prev = next; }
  return prev;
}
/** Pixels that differ by more than CHANNEL in any channel; `rows` limits the comparison to the first rows (the PNG has a footer under the canvas). */
function differing(a, b, rows = Math.min(a.h, b.h)) {
  if (a.w !== b.w) return Infinity;
  let n = 0; const total = a.w * rows;
  for (let p = 0; p < total; p++) { const k = p * 4; if (Math.abs(a.rgba[k] - b.rgba[k]) > CHANNEL || Math.abs(a.rgba[k + 1] - b.rgba[k + 1]) > CHANNEL || Math.abs(a.rgba[k + 2] - b.rgba[k + 2]) > CHANNEL) n++; }
  return n;
}
// The page's own modelViewSnapshot module: after the dev server has hot-updated files the app may hold it under a URL with a ?t= stamp, and a plain import() of the bare URL would be a SECOND
// instance with no state (first run of the breaks: camera "n/a"). So every URL the page has loaded for it is tried, newest first, and the first instance that has the state asked for answers.
const fromAppModule = (page, pickSource) => page.evaluate(async (source) => {
  const urls = [...new Set(performance.getEntriesByType("resource").map((e) => e.name).filter((n) => /\/src\/studio\/modelViewSnapshot\.ts(\?|$)/.test(n)))].reverse();
  urls.push(location.origin + "/src/studio/modelViewSnapshot.ts");
  for (const url of urls) { const m = await import(url); const answer = new Function("m", source)(m); if (answer) return answer; }
  return null;
}, pickSource);
const camera = (page) => fromAppModule(page, "const v = m.latestModelView(); return v ? { scene: v.sceneId, plan: v.view.plan, position: [...v.camera.position] } : null;");
const recordedNow = (page) => fromAppModule(page, "const r = m.recordedModelView(); return r ? { scene: r.sceneId, position: [...r.camera.position], hidden: [...(r.visibility?.hidden ?? [])], note: r.annotation } : null;");
const storedRecords = (page) => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("xray:model-view-record:v2:")).map(([key, raw]) => ({ key, raw, hidden: JSON.parse(raw).visibility?.hidden ?? null })));
const appIds = (page) => page.locator(SEL).first().evaluate((c) => JSON.parse(c.dataset.visibleObjectIds ?? "[]"));
const chipState = (page) => page.evaluate(() => {
  const root = document.querySelector('[data-testid="model-visibility"]');
  const chips = [...root.querySelectorAll("button[data-visibility-facet]")].map((b) => ({ key: b.getAttribute("data-visibility-facet"), group: b.closest("[data-visibility-group]")?.getAttribute("data-visibility-group"), pressed: b.getAttribute("aria-pressed") }));
  return { chips, status: root.querySelector('[data-testid="model-visibility-hidden"]')?.textContent?.trim() ?? null };
});
const hiddenKeys = (state) => state.chips.filter((c) => c.pressed === "false").map((c) => c.key);

// ------------------------------------------------------------------ driving the page (real clicks)
const kickerWait = (page, text) => page.waitForFunction((t) => (document.querySelector("section.live-wireframe h2.kicker")?.textContent ?? "").toLowerCase().includes(t.toLowerCase()), text, { timeout: 150000 });
const goVisualise = async (page, mode) => {
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(900);
  await page.getByRole("button", { name: "3D viewer", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(700);
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await kickerWait(page, mode.kicker); await page.waitForTimeout(3000);
};
const goRenders = async (page) => { await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(900); await page.getByRole("button", { name: "Renders", exact: true }).first().click(); await page.waitForTimeout(1200); };
const restoreButton = (page) => page.getByRole("button", { name: "Restore camera in Model" });
const pill = (page, name) => page.locator("section.live-wireframe").getByRole("button", { name, exact: true }).first();
/** The parts list is a closed "Show or hide parts" row: open it with a real click when it is closed. */
async function openParts(page) {
  const closed = page.locator('[data-testid="model-visibility-details"]:not([open]) > summary'), n = await closed.count();
  for (let i = 0; i < n; i++) { const summary = closed.nth(i); if (await summary.isVisible()) { await summary.scrollIntoViewIfNeeded(); await summary.click(); await page.waitForTimeout(300); } }
}
/** Press the chips (real clicks) until exactly `hidden` is hidden. */
async function setHidden(page, hidden) {
  await openParts(page);
  const state = await chipState(page);
  for (const chip of state.chips) {
    if (hidden.includes(chip.key) !== (chip.pressed === "false")) { await page.locator(`[data-testid="model-visibility"] [data-visibility-facet="${chip.key}"]`).click(); await page.waitForTimeout(350); }
  }
  await page.waitForTimeout(500);
}
const backToCanvas = async (page, mode) => { await scrollCanvasIntoView(page, SEL); };
async function restoreAndSettle(page, mode) {
  await restoreButton(page).click(); await page.waitForTimeout(1500);
  await kickerWait(page, mode.kicker); await page.waitForTimeout(6500);
  await scrollCanvasIntoView(page, SEL);
}

function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    const row = { viewport: walk.name, stage, id, pass: !!pass, detail };
    if (lookOnly) { evidence.observations.push(row); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name} ${stage} ${id}: ${detail}`); }
    else { evidence.checks.push(row); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name} ${stage} ${id}: ${detail}`); }
    return !!pass;
  };
}
async function shot(page, evidence, walk, name) {
  const file = `${walk.name.replace(" / ", "-")}-${name}.png`, bytes = await page.screenshot({ path: join(shotDir, file), fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}
/** PNG button: the file is the canvas plus a footer carrying the note while the record matches; its top rows are the canvas pixels. */
async function exportPng(page, evidence, walk, record, stage, expected, note) {
  await page.evaluate(() => { window.__pngText = []; if (window.__fillTextHooked) return; window.__fillTextHooked = true; const o = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__pngText.push(String(t)); return o.call(this, t, ...a); }; });
  const live = await snap(page);
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), pill(page, "PNG").click()]);
  const name = `${walk.name.replace(" / ", "-")}-${stage}-${download.suggestedFilename()}`, path = join(exportDir, name);
  await download.saveAs(path);
  const bytes = readFileSync(path); let png = null, readError = null;
  try { png = readPng(bytes); } catch (error) { readError = String(error.message ?? error); }
  const text = (await page.evaluate(() => window.__pngText.join(" "))).replace(/\s+/g, " ");
  record(stage, "png-is-a-valid-recorded-view-file", !!png && download.suggestedFilename().endsWith("recorded-view.png") && png.width === live.w && png.height > live.h, `${download.suggestedFilename()} ${png ? `${png.width}x${png.height}` : readError} against canvas ${live.w}x${live.h}`);
  if (png) {
    const n = differing({ w: png.width, h: png.height, rgba: png.rgba }, live, live.h);
    record(stage, "png-top-is-the-set-on-screen", n <= SAME_MAX, `${n} pixels of the PNG's canvas rows differ from the canvas by more than ${CHANNEL} (the set on screen)`);
    record(stage, "png-differs-from-the-other-set", differing({ w: png.width, h: png.height, rgba: png.rgba }, expected.other, live.h) >= DIFFERENT_MIN, `${differing({ w: png.width, h: png.height, rgba: png.rgba }, expected.other, live.h)} pixels differ from the picture with the other set`);
  }
  record(stage, "png-footer-carries-the-note", text.includes(note), `the footer ${text.includes(note) ? "carries" : "does not carry"} "${note}"`);
  evidence.exports.push({ viewport: walk.name, file: `exports/${tag}/${name}`, sha256: sha(bytes), dims: png ? { w: png.width, h: png.height } : null });
}

async function walkOne(browser, vp, mode, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: `${vp.name} / ${mode.id}`, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  try {
    // ---------------------------------------------------------------- S0 open the model; read the chips
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: mode.name, mimeType: "application/pdf", buffer: readFileSync(mode.file) }); await page.waitForTimeout(3500);
    await goVisualise(page, mode); await scrollCanvasIntoView(page, SEL);
    const kicker = (await page.locator("section.live-wireframe h2.kicker").first().innerText()).replace(/\s+/g, " ");
    record("S0", "the-viewer-is-the-expected-view", kicker.toLowerCase().includes(mode.kicker.toLowerCase()), `the viewer says "${kicker}"`);
    await openParts(page);
    const chips0 = await chipState(page), kinds = chips0.chips.filter((c) => c.group === "kind").map((c) => c.key);
    record("S0", "kind-chips-offered-and-all-shown", kinds.length >= 3 && hiddenKeys(chips0).length === 0, `kind chips ${kinds.join(", ")}; hidden at start: ${hiddenKeys(chips0).length}`);
    // Set B is a kind with a large share of the picture where there is one (the framing's studs: 286 parts), so that it is told apart from set A and from everything shown by pixels.
    const A = [kinds[0], kinds[kinds.length - 1]], B = [kinds.includes("kind:frame-stud") ? "kind:frame-stud" : kinds[1]];

    // ---------------------------------------------------------------- S1 three sets, read from the pixels at one fixed camera
    await setHidden(page, []); const pAll = await snap(page); const idsAll = await appIds(page); const cam0 = await camera(page);
    await setHidden(page, A); const pA = await snap(page); const idsA = await appIds(page);
    await setHidden(page, B); const pB = await snap(page); const idsB = await appIds(page);
    await setHidden(page, A);
    const pA2 = await snap(page), camA = await camera(page);
    record("S1", "the-three-sets-look-different", differing(pAll, pA) >= DIFFERENT_MIN && differing(pAll, pB) >= DIFFERENT_MIN && differing(pA, pB) >= DIFFERENT_MIN,
      `pixels differing: all/A ${differing(pAll, pA)}, all/B ${differing(pAll, pB)}, A/B ${differing(pA, pB)} (A hides ${A.join(" + ")}, B hides ${B.join(" + ")})`);
    record("S1", "set-A-is-the-same-picture-each-time", differing(pA, pA2) <= SAME_MAX, `${differing(pA, pA2)} pixels differ between the first and the second picture of set A`);
    record("S1", "the-camera-does-not-move-while-filtering", !!cam0 && !!camA && gap(cam0.position, camA.position) < 1e-6, `largest camera position gap ${cam0 && camA ? f(gap(cam0.position, camA.position), 6) : "n/a"}`);
    record("S1", "the-viewers-own-lists-differ-too", idsA.length < idsAll.length && idsB.length < idsAll.length && !sameSet(idsA, idsB), `drawn ids: all ${idsAll.length}, A ${idsA.length}, B ${idsB.length}`);
    await shot(page, evidence, walk, "S1-set-A-hidden");

    // ---------------------------------------------------------------- S2 record set A, change the set and the camera, restore
    await goRenders(page);
    await page.getByLabel("Snapshot note").fill(NOTE_A);
    await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(900);
    const rec1 = await recordedNow(page), stored1 = await storedRecords(page);
    record("S2", "the-record-holds-exactly-set-A", !!rec1 && sameSet(rec1.hidden, A) && stored1.length === 1 && sameSet(stored1[0].hidden ?? [], A), `session record hidden ${JSON.stringify(rec1?.hidden)}, stored records ${stored1.length} with hidden ${JSON.stringify(stored1[0]?.hidden)}; set A is ${JSON.stringify(A)}`);
    await page.getByRole("button", { name: "Adjust Model camera", exact: true }).click(); await kickerWait(page, mode.kicker); await page.waitForTimeout(2500); await scrollCanvasIntoView(page, SEL);
    await setHidden(page, B); await dragOn(page, SEL, 110, -70, "left", { steps: 12 });
    const pMoved = await snap(page);
    record("S2", "set-and-camera-were-changed-before-restoring", differing(pMoved, pA) >= DIFFERENT_MIN, `${differing(pMoved, pA)} pixels differ from the recorded picture before Restore`);
    await goRenders(page);
    await restoreAndSettle(page, mode);
    const pR = await snap(page), camR = await camera(page), stateR = await chipState(page), idsR = await appIds(page);
    record("S2", "restore-gives-the-recorded-picture", differing(pR, pA) <= SAME_MAX, `${differing(pR, pA)} pixels differ from the picture recorded with set A`);
    record("S2", "restore-puts-the-camera-back", !!camR && !!rec1 && gap(camR.position, rec1.position) < 1e-3, `largest camera position gap ${camR && rec1 ? f(gap(camR.position, rec1.position)) : "n/a"}`);
    record("S2", "restore-presses-the-chips-of-set-A", sameSet(hiddenKeys(stateR), A) && /hidden: 2 kinds/.test(stateR.status ?? ""), `hidden chips ${JSON.stringify(hiddenKeys(stateR))}, status "${stateR.status}"`);
    record("S2", "restore-gives-the-viewers-list-of-set-A", sameSet(idsR, idsA), `drawn ids ${idsR.length} against ${idsA.length} when set A was recorded`);
    await shot(page, evidence, walk, "S2-restored");

    // ---------------------------------------------------------------- S3 the PNG after the restore is that picture plus the note
    await exportPng(page, evidence, walk, record, "S3", { other: pB }, NOTE_A);

    // ---------------------------------------------------------------- S4 a reload between recording and restoring
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
    await goRenders(page);
    const offered = await restoreButton(page).isEnabled().catch(() => false), stored4 = await storedRecords(page);
    record("S4", "after-a-reload-the-record-is-offered-with-set-A", offered && stored4.length === 1 && sameSet(stored4[0].hidden ?? [], A), `Restore camera in Model ${offered ? "is offered" : "is not offered"}; stored hidden ${JSON.stringify(stored4[0]?.hidden)}`);
    if (offered) {
      await restoreAndSettle(page, mode);
      const pR2 = await snap(page), camR2 = await camera(page), stateR2 = await chipState(page), idsR2 = await appIds(page);
      record("S4", "restore-after-reload-gives-the-recorded-picture", differing(pR2, pA) <= SAME_MAX, `${differing(pR2, pA)} pixels differ from the picture recorded with set A`);
      record("S4", "restore-after-reload-puts-the-camera-back", !!camR2 && !!rec1 && gap(camR2.position, rec1.position) < 1e-3, `largest camera position gap ${camR2 && rec1 ? f(gap(camR2.position, rec1.position)) : "n/a"}`);
      record("S4", "restore-after-reload-presses-the-chips-of-set-A", sameSet(hiddenKeys(stateR2), A), `hidden chips ${JSON.stringify(hiddenKeys(stateR2))}`);
      record("S4", "restore-after-reload-gives-the-viewers-list-of-set-A", sameSet(idsR2, idsA), `drawn ids ${idsR2.length} against ${idsA.length}`);
      await shot(page, evidence, walk, "S4-restored-after-reload");
      await exportPng(page, evidence, walk, record, "S4", { other: pB }, NOTE_A);

      // -------------------------------------------------------------- S5 a second set replaces the first, and survives a reload too
      await setHidden(page, B);
      const pB2 = await snap(page);
      record("S5", "set-B-is-the-same-picture-as-before", differing(pB2, pB) <= SAME_MAX, `${differing(pB2, pB)} pixels differ from the first picture of set B`);
      await goRenders(page);
      await page.getByLabel("Snapshot note").fill(NOTE_B);
      await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(900);
      const stored5 = await storedRecords(page);
      record("S5", "one-record-holding-exactly-set-B", stored5.length === 1 && sameSet(stored5[0].hidden ?? [], B) && stored5[0].raw !== stored4[0].raw, `stored records ${stored5.length}, hidden ${JSON.stringify(stored5[0]?.hidden)}, bytes ${stored5[0]?.raw !== stored4[0]?.raw ? "differ from" : "equal to"} the first record`);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
      await goRenders(page);
      await restoreAndSettle(page, mode);
      const pR3 = await snap(page), stateR3 = await chipState(page), idsR3 = await appIds(page);
      record("S5", "restore-after-reload-gives-set-B", differing(pR3, pB) <= SAME_MAX && differing(pR3, pA) >= DIFFERENT_MIN, `${differing(pR3, pB)} pixels differ from set B's picture, ${differing(pR3, pA)} from set A's`);
      record("S5", "restore-presses-the-chips-of-set-B", sameSet(hiddenKeys(stateR3), B) && sameSet(idsR3, idsB), `hidden chips ${JSON.stringify(hiddenKeys(stateR3))}; drawn ids ${idsR3.length} against ${idsB.length}`);
      await shot(page, evidence, walk, "S5-set-B-restored-after-reload");
    }
    if (!offered) record("S5", "later-stages-were-run", false, "the restore after the reload, its PNG and the second set were not run: nothing was offered to restore after the reload");
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.r04-drawing-sets/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/traceRecord.ts", "src/studio/modelViewSnapshot.ts", "src/studio/modelVisibility.ts", "src/studio/ModelVisibilityControls.tsx"], fixtures: { framing: "proof/growth/2026-10-30-framing-junction-studs/fixture/Synthetic-Junction-Inside-90.pdf", plan: "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf" } });
evidence.observations = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) for (const mode of MODES.filter((m) => !onlyMode || m.id === onlyMode)) { console.log(`--- ${vp.name} / ${mode.id}`); await walkOne(browser, vp, mode, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, lookOnlyObservations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `r04-drawing-sets-${tag}${only ? "-" + only : ""}${onlyMode ? "-" + onlyMode : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`r04-drawing-sets ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (look-only observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
