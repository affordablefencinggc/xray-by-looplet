// A saved view of the trace viewer (the generated wall framing and the plain plan trace) must be put back by Restore camera in Model; a record of another trace must still be refused.
// Real clicks, drags and file choosers in headless Chromium. Camera numbers come from the camera the viewer publishes (the one Record camera keeps).
//   node fix-framing-restore-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone] [--mode=framing|plan-trace]
// Per mode and size, in order:
//   S0 open the trace, press Plan and drag the camera away from the default
//   S1 same session: type a note, Record camera, Restore camera in Model: put back (camera within 0.001, Plan on, no "earlier trace" note), then the PNG carries the note
//   S2 reload between record and restore: the stored record is read back and put back, the PNG carries the note
//   S3 another trace: the stored record's scene digest is replaced by another one (as if it were taken of an earlier trace), reload, Restore: REFUSED with the note, the camera stays where the viewer put it
//   S4 another drawing opened and back: the record is not offered for the other drawing; back on the first the same trace's record is put back
// phone 390x844 is a look only (checks recorded as observations).
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, dragOn, makeEvidence, repoRootOf, scrollCanvasIntoView, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const onlyMode = args.find((a) => a.startsWith("--mode="))?.slice(7);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const SEL = "section.live-wireframe canvas";
const NOTE = "Framing restore note: north corner";
const shotDir = join(packageDir, "runs", tag), exportDir = join(packageDir, "exports", tag);
mkdirSync(shotDir, { recursive: true }); mkdirSync(exportDir, { recursive: true });
const FRAMING = { id: "framing", file: join(repoRoot, "proof/growth/2026-10-30-framing-junction-studs/fixture/Synthetic-Junction-Inside-90.pdf"), name: "Synthetic-Junction-Inside-90.pdf", kicker: "Generated wall framing", scene: "trace-framing" };
const PLAN = { id: "plan-trace", file: join(repoRoot, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf"), name: "Synthetic-Printed-Scale-Plan.pdf", kicker: "Automatic plan trace", scene: "plan-trace" };
const MODES = [{ ...FRAMING, other: PLAN }, { ...PLAN, other: FRAMING }];
const f = (v, n = 4) => (Number.isFinite(v) ? v.toFixed(n) : String(v));
const gap = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

const latest = (page) => page.evaluate(async () => { const m = await import("/src/studio/modelViewSnapshot.ts"); const v = m.latestModelView(); return v ? { scene: v.sceneId, plan: v.view.plan, position: [...v.camera.position], up: [...v.camera.up] } : null; });
const recordedNow = (page) => page.evaluate(async () => { const m = await import("/src/studio/modelViewSnapshot.ts"); const r = m.recordedModelView(); return r ? { scene: r.sceneId, sha8: r.sceneSha256.slice(0, 8), plan: r.view.plan, position: [...r.camera.position], note: r.annotation } : null; });
async function settled(page) {
  let previous = await latest(page);
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(350);
    const next = await latest(page);
    if (previous && next && next.position.every((v, k) => Math.abs(v - previous.position[k]) < 1e-7)) return next;
    previous = next;
  }
  return previous;
}
const kickerWait = (page, text) => page.waitForFunction((t) => (document.querySelector("section.live-wireframe h2.kicker")?.textContent ?? "").toLowerCase().includes(t.toLowerCase()), text, { timeout: 150000 });
const staleNote = (page) => page.evaluate(() => document.body.innerText.includes("earlier trace of this drawing"));
const goVisualise = async (page, mode) => {
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(900);
  await page.getByRole("button", { name: "3D viewer", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(700);
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await kickerWait(page, mode.kicker); await page.waitForTimeout(3000);
};
const goRenders = async (page) => { await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(900); await page.getByRole("button", { name: "Renders", exact: true }).first().click(); await page.waitForTimeout(1200); };
const pill = (page, name) => page.locator("section.live-wireframe").getByRole("button", { name, exact: true }).first();
const restoreButton = (page) => page.getByRole("button", { name: "Restore camera in Model" });
async function restoreAndRead(page, mode) {
  await restoreButton(page).click(); await page.waitForTimeout(1500);
  await kickerWait(page, mode.kicker); await page.waitForTimeout(6500);
  await scrollCanvasIntoView(page, SEL);
  return { cam: await settled(page), stale: await staleNote(page) };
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
/** The PNG button of the viewer: with a matching record it adds the note as a footer and is named recorded-view.png. */
async function exportPng(page, evidence, walk, record, stage, expectNote) {
  await page.evaluate(() => { if (window.__fillTextHooked) { window.__pngText = []; return; } window.__pngText = []; window.__fillTextHooked = true; const o = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__pngText.push(String(t)); return o.call(this, t, ...a); }; });
  const canvas = await page.locator(SEL).first().evaluate((c) => ({ width: c.width, height: c.height }));
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), pill(page, "PNG").click()]);
  const name = `${walk.name.replace(" / ", "-")}-${stage}-${download.suggestedFilename()}`, path = join(exportDir, name);
  await download.saveAs(path);
  const bytes = readFileSync(path), dims = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  const text = (await page.evaluate(() => window.__pngText.join(" "))).replace(/\s+/g, " ");
  evidence.exports.push({ viewport: walk.name, file: `exports/${tag}/${name}`, sha256: sha(bytes), dims, canvas, suggested: download.suggestedFilename(), footerHasNote: text.includes(NOTE) });
  record(stage, "png-note-follows-the-record", expectNote ? download.suggestedFilename().endsWith("recorded-view.png") && dims.height > canvas.height && text.includes(NOTE) : !text.includes(NOTE),
    `${download.suggestedFilename()} ${dims.width}x${dims.height} against canvas ${canvas.width}x${canvas.height}; the footer ${text.includes(NOTE) ? "carries" : "does not carry"} the note`);
}

async function walkOne(browser, vp, mode, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: `${vp.name} / ${mode.id}`, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  try {
    // S0
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: mode.name, mimeType: "application/pdf", buffer: readFileSync(mode.file) }); await page.waitForTimeout(3500);
    await goVisualise(page, mode); await scrollCanvasIntoView(page, SEL);
    const kicker = (await page.locator("section.live-wireframe h2.kicker").first().innerText()).replace(/\s+/g, " ");
    record("S0", "the-viewer-is-the-expected-view", kicker.toLowerCase().includes(mode.kicker.toLowerCase()), `the viewer says "${kicker}"`);
    await pill(page, "Plan").click(); await page.waitForTimeout(900);
    await dragOn(page, SEL, 120, -90, "left", { steps: 14 });
    const c0 = await settled(page);
    record("S0", "camera-moved-from-the-default", c0.plan === true && c0.scene === mode.scene, `scene ${c0.scene}, Plan ${c0.plan}, camera ${c0.position.map((v) => f(v, 2)).join(", ")}`);
    await shot(page, evidence, walk, "S0-camera-moved");

    // S1 same session
    await goRenders(page);
    await page.getByLabel("Snapshot note").fill(NOTE);
    await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(900);
    const rec1 = await recordedNow(page);
    record("S1", "the-view-is-recorded-with-its-note", !!rec1 && rec1.scene === mode.scene && rec1.note === NOTE, `recorded ${JSON.stringify(rec1 && { scene: rec1.scene, sha8: rec1.sha8, plan: rec1.plan, note: rec1.note })}`);
    const r1 = await restoreAndRead(page, mode);
    record("S1", "restore-is-not-refused-as-an-earlier-trace", !r1.stale, `the page ${r1.stale ? "SAYS" : "does not say"} the saved view was taken of an earlier trace`);
    record("S1", "restore-puts-the-recorded-camera-back", !!r1.cam && gap(r1.cam.position, rec1.position) < 1e-3 && r1.cam.plan === rec1.plan, `largest camera position gap to the recorded one ${r1.cam ? f(gap(r1.cam.position, rec1.position)) : "n/a"}, Plan ${r1.cam?.plan}`);
    await shot(page, evidence, walk, "S1-restored");
    await exportPng(page, evidence, walk, record, "S1", true);

    // S2 reload between record and restore
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
    await goRenders(page);
    const offered = await restoreButton(page).isVisible().catch(() => false);
    record("S2", "after-a-reload-the-record-is-offered", offered, `Restore camera in Model ${offered ? "is" : "is not"} shown after the reload`);
    if (offered) {
      const r2 = await restoreAndRead(page, mode);
      record("S2", "restore-is-not-refused-as-an-earlier-trace", !r2.stale, `the page ${r2.stale ? "SAYS" : "does not say"} the saved view was taken of an earlier trace`);
      record("S2", "restore-puts-the-recorded-camera-back", !!r2.cam && gap(r2.cam.position, rec1.position) < 1e-3 && r2.cam.plan === rec1.plan, `largest camera position gap to the recorded one ${r2.cam ? f(gap(r2.cam.position, rec1.position)) : "n/a"}, Plan ${r2.cam?.plan}`);
      await shot(page, evidence, walk, "S2-restored-after-reload");
      await exportPng(page, evidence, walk, record, "S2", true);
    }

    // S3 another trace: the stored record's scene digest is another one
    const tampered = await page.evaluate(() => {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record:v2:")); if (keys.length !== 1) return { keys: keys.length };
      const r = JSON.parse(localStorage.getItem(keys[0])); const before = r.sceneSha256.slice(0, 8); r.sceneSha256 = "f".repeat(64); localStorage.setItem(keys[0], JSON.stringify(r)); return { keys: 1, before };
    });
    record("S3", "the-stored-record-was-changed-to-another-trace", tampered.keys === 1, `stored record's scene digest ${tampered.before} replaced by ffffffff`);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
    await goRenders(page);
    const offered3 = await restoreButton(page).isVisible().catch(() => false);
    record("S3", "the-other-trace-record-is-offered", offered3, `Restore camera in Model ${offered3 ? "is" : "is not"} shown`);
    if (offered3) {
      const r3 = await restoreAndRead(page, mode);
      record("S3", "restore-is-refused-with-the-note", r3.stale, `the page ${r3.stale ? "SAYS" : "does not say"} the saved view was taken of an earlier trace`);
      record("S3", "the-other-trace-camera-is-not-applied", !!r3.cam && gap(r3.cam.position, rec1.position) > 1 && r3.cam.plan === false, `largest camera position gap to the recorded one ${r3.cam ? f(gap(r3.cam.position, rec1.position)) : "n/a"}, Plan ${r3.cam?.plan}: the viewer kept its own default view`);
      await shot(page, evidence, walk, "S3-refused-another-trace");
    }

    // S4 another drawing opened and back
    await pill(page, "Plan").click(); await page.waitForTimeout(900);
    await goRenders(page);
    await page.getByLabel("Snapshot note").fill(NOTE);
    await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(900);
    const rec4 = await recordedNow(page);
    record("S4", "the-view-is-recorded-again", !!rec4 && rec4.scene === mode.scene, `recorded ${JSON.stringify(rec4 && { scene: rec4.scene, sha8: rec4.sha8, plan: rec4.plan })}`);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(1200);
    const [chooser2] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add drawing", exact: true }).first().click()]);
    await chooser2.setFiles({ name: mode.other.name, mimeType: "application/pdf", buffer: readFileSync(mode.other.file) }); await page.waitForTimeout(3500);
    const docs = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { active: j.activeDocumentId, names: j.documents.map((d) => [d.id, d.name]) }; });
    const activeName = docs.names.find(([id]) => id === docs.active)?.[1];
    record("S4", "another-drawing-is-open", activeName === mode.other.name, `the active drawing is ${activeName}`);
    await goRenders(page);
    const offeredOther = await restoreButton(page).isVisible().catch(() => false);
    const enabledOther = offeredOther ? await restoreButton(page).isEnabled().catch(() => false) : false;
    record("S4", "the-record-is-not-offered-for-the-other-drawing", !enabledOther, `Restore camera in Model ${offeredOther ? (enabledOther ? "is shown and enabled" : "is shown but disabled") : "is not shown"} while ${activeName} is open`);
    await shot(page, evidence, walk, "S4-renders-with-the-other-drawing");
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(1200);
    // The Source drawing select has a zero-size box (visually hidden): a real pointer cannot reach it, so the switch is Playwright's forced select (a real change event on the page's own control).
    await page.locator('select[aria-label="Source drawing"]').selectOption({ label: mode.name }, { force: true }); await page.waitForTimeout(2500);
    const back = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return j.documents.find((d) => d.id === j.activeDocumentId)?.name; });
    record("S4", "back-on-the-first-drawing", back === mode.name, `the active drawing is ${back}`);
    await goRenders(page);
    const offeredBack = await restoreButton(page).isVisible().catch(() => false);
    record("S4", "back-on-the-first-drawing-its-record-is-offered", offeredBack, `Restore camera in Model ${offeredBack ? "is" : "is not"} shown`);
    if (offeredBack) {
      const r4 = await restoreAndRead(page, mode);
      record("S4", "back-on-the-first-drawing-restore-is-not-refused", !r4.stale, `the page ${r4.stale ? "SAYS" : "does not say"} the saved view was taken of an earlier trace`);
      record("S4", "back-on-the-first-drawing-the-camera-is-put-back", !!r4.cam && !!rec4 && gap(r4.cam.position, rec4.position) < 1e-3 && r4.cam.plan === rec4.plan, `largest camera position gap to the recorded one ${r4.cam && rec4 ? f(gap(r4.cam.position, rec4.position)) : "n/a"}, Plan ${r4.cam?.plan}`);
      await shot(page, evidence, walk, "S4-back-restored");
    }
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.fix-framing-restore/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/traceDigestState.ts"], fixtures: { framing: "proof/growth/2026-10-30-framing-junction-studs/fixture/Synthetic-Junction-Inside-90.pdf", plan: "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf" } });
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
writeFileSync(join(packageDir, "browser", `fix-framing-restore-${tag}${only ? "-" + only : ""}${onlyMode ? "-" + onlyMode : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`fix-framing-restore ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (look-only observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
