// Plan view of the source-model viewer (Visualise > 3D viewer): can it be steered? Daniel, 2026-11-07: "in this mode the movement is near impossible to control".
// Real pointer drags and key presses on the two views that share SourceModelViewer.tsx's Plan camera: the automatic plan trace (synthetic printed-scale plan) and the generated wall
// framing (synthetic junction sheet, 705 parts). After every move the camera the viewer publishes (position, target, up: the same camera Record camera keeps) is read and the picture's
// basis is worked out from it with plain vector arithmetic written here: where WORLD VERTICAL points on the screen. A level camera tilted `polar` degrees from the top shows world
// vertical sin(polar) up the screen and none sideways; a rolled picture shows some sideways or a negative amount (on its side, upside down).
//   node plan-orbit-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone]
// desktop 1280x800 and tablet 834x1112 are the evidence; phone 390x844 is a look only (its checks are recorded as observations, not pass or fail).
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, dragOn, makeEvidence, openDrawing, repoRootOf, scrollCanvasIntoView, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const onlyMode = args.find((a) => a.startsWith("--mode="))?.slice(7);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const SEL = "section.live-wireframe canvas";
const shotDir = join(packageDir, "runs", tag);
mkdirSync(shotDir, { recursive: true });
const MODES = [
  { id: "plan-trace", file: join(repoRoot, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf"), name: "Synthetic-Printed-Scale-Plan.pdf", kicker: /Automatic plan trace/, scene: "plan-trace" },
  { id: "framing", file: join(repoRoot, "proof/growth/2026-10-30-framing-junction-studs/fixture/Synthetic-Junction-Inside-90.pdf"), name: "Synthetic-Junction-Inside-90.pdf", kicker: /Generated wall framing/, scene: "trace-framing" },
];

// ------------------------------------------------------------------ plain vector arithmetic (no three.js, no app code)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
/** The screen basis of a camera at `position` looking at `target` with `up` (the lookAt construction), and what it says about world vertical. */
function metrics(c) {
  const d = unit(sub(c.target, c.position)), right = unit(cross(d, c.up)), screenUp = cross(right, d), away = unit(sub(c.position, c.target));
  return { rightY: right[1], upY: screenUp[1], northDot: dot(screenUp, [0, 0, -1]), polarDeg: (Math.acos(Math.max(-1, Math.min(1, away[1]))) * 180) / Math.PI, azimuthDeg: (Math.atan2(away[0], away[2]) * 180) / Math.PI, up: c.up, distance: Math.hypot(...sub(c.position, c.target)) };
}
const f = (v, n = 3) => (Number.isFinite(v) ? v.toFixed(n) : String(v));
const angleGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// ------------------------------------------------------------------ driving the page
const camera = (page) => page.evaluate(async () => { const m = await import("/src/studio/modelViewSnapshot.ts"); const v = m.latestModelView(); return v ? { scene: v.sceneId, plan: v.view.plan, position: v.camera.position, target: v.camera.target, up: v.camera.up } : null; });
async function settledCamera(page) {
  let previous = await camera(page);
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(350);
    const next = await camera(page);
    if (previous && next && next.position.every((v, k) => Math.abs(v - previous.position[k]) < 1e-7) && next.up.every((v, k) => Math.abs(v - previous.up[k]) < 1e-9)) return next;
    previous = next;
  }
  return previous;
}
async function openTrace(page, mode) {
  await openDrawing(page, mode.name, "application/pdf", readFileSync(mode.file), 3500);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await page.waitForFunction((re) => { const s = document.querySelector("section.live-wireframe"); const k = s?.querySelector("h2.kicker")?.textContent ?? ""; return s && s.getAttribute("data-live-status") !== "running" && s.querySelector("canvas") && new RegExp(re, "i").test(k); }, mode.kicker.source, { timeout: 150000 });
  await page.waitForTimeout(2500);
}
const goModel = async (page, mode) => {
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(900);
  await page.getByRole("button", { name: "3D viewer", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(900);
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await page.waitForFunction((re) => new RegExp(re, "i").test(document.querySelector("section.live-wireframe h2.kicker")?.textContent ?? ""), mode.kicker.source, { timeout: 150000 }); await page.waitForTimeout(2500);
};
const goRenders = async (page) => { await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(900); await page.getByRole("button", { name: "Renders", exact: true }).first().click(); await page.waitForTimeout(1200); };
const pill = (page, name) => page.locator("section.live-wireframe").getByRole("button", { name, exact: true }).first();
const canvasHeight = (page) => page.locator(SEL).first().evaluate((c) => c.getBoundingClientRect().height);

function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    if (lookOnly) { evidence.observations.push({ viewport: walk.name, stage, id, pass: !!pass, detail }); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name.split(" ")[0]} ${stage} ${id}: ${detail}`); }
    else { evidence.checks.push({ viewport: walk.name, stage, id, pass: !!pass, detail }); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name.split(" ")[0]} ${stage} ${id}: ${detail}`); }
    return !!pass;
  };
}
async function shot(page, evidence, walk, name) {
  const path = join(shotDir, `${walk.name.replace(" / ", "-")}-${name}.png`);
  const bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${walk.name.replace(" / ", "-")}-${name}.png`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}
const LEVEL = 0.01;
/** One read after a move: the picture is level and the model stands up on the screen. */
function levelChecks(record, stage, label, c) {
  const m = metrics(c);
  record(stage, "horizon-is-level", Math.abs(m.rightY) < LEVEL, `${label}: the screen's horizontal axis has ${f(m.rightY)} of world vertical in it (spin ${f(m.azimuthDeg, 0)} degrees, ${f(m.polarDeg, 1)} degrees from the top)`);
  record(stage, "world-vertical-points-up-the-screen", Math.abs(m.upY - Math.sin((m.polarDeg * Math.PI) / 180)) < LEVEL && m.upY > 0.3, `${label}: world vertical reads ${f(m.upY)} up the screen; a level camera ${f(m.polarDeg, 1)} degrees from the top shows ${f(Math.sin((m.polarDeg * Math.PI) / 180))}`);
  return m;
}
/** Tilt away from the top view with real vertical drags until the camera is within `lo`..`hi` degrees of straight above. */
async function tiltTo(page, lo, hi, record, stage) {
  const h = await canvasHeight(page);
  for (let attempt = 0; attempt < 5; attempt++) {
    const m = metrics(await settledCamera(page));
    if (m.polarDeg >= lo && m.polarDeg <= hi) return m;
    const wantDeg = (lo + hi) / 2 - m.polarDeg, dy = (h * wantDeg) / 360; // rotateUp(2 pi dy / height): one drag of a full height is one turn
    await dragOn(page, SEL, 0, -dy, "left", { steps: 12 });
  }
  const last = metrics(await settledCamera(page));
  record(stage, "tilt-reached", last.polarDeg >= lo && last.polarDeg <= hi, `the camera is ${f(last.polarDeg, 1)} degrees from the top after the vertical drags (wanted ${lo} to ${hi})`);
  return last;
}
/** Four reads about 90 degrees apart: the first as it is, then three horizontal drags of a quarter of the canvas height (a quarter turn each). */
async function fourSpins(page, evidence, walk, record, stage, label, shotName) {
  const reads = [], h = await canvasHeight(page);
  for (let k = 0; k < 4; k++) {
    if (k > 0) await dragOn(page, SEL, h / 4, 0, "left", { steps: 14 });
    const c = await settledCamera(page);
    reads.push(levelChecks(record, `${stage}-spin${k}`, label, c));
    if (shotName) await shot(page, evidence, walk, `${shotName}-spin${k}`);
  }
  const gaps = reads.map((m, i) => angleGap(m.azimuthDeg, reads[(i + 1) % 4].azimuthDeg));
  record(stage, "the-four-reads-go-round-the-model", gaps.every((g) => g > 60) && reads.every((m) => m.polarDeg > 10), `spins ${reads.map((m) => f(m.azimuthDeg, 0)).join(", ")} degrees at ${reads.map((m) => f(m.polarDeg, 0)).join(", ")} degrees from the top: a left drag spins the model round, as before`);
  return reads;
}

async function walkOne(browser, vp, mode, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: `${vp.name} / ${mode.id}`, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  try {
    await openTrace(page, mode);
    await scrollCanvasIntoView(page, SEL);
    const kicker = (await page.locator("section.live-wireframe h2.kicker").first().innerText()).replace(/\s+/g, " ");
    record("S0", "the-viewer-is-the-expected-view", new RegExp(mode.kicker.source, "i").test(kicker), `the viewer says "${kicker}"`);
    const c0 = await settledCamera(page);
    record("S0", "isometric-camera-up-is-world-up", !!c0 && c0.scene === mode.scene && c0.up.every((v, i) => Math.abs(v - [0, 1, 0][i]) < 1e-9), `published scene ${c0?.scene}, up ${JSON.stringify(c0?.up)}`);
    levelChecks(record, "S0", "isometric as opened", c0);

    // Plan pill, pressed by a real click
    await pill(page, "Plan").click(); await page.waitForTimeout(900);
    const c1 = await settledCamera(page), m1 = metrics(c1);
    record("S1", "plan-view-is-on", c1.plan === true, `the recorded view says plan ${c1.plan}`);
    record("S1", "plan-camera-up-is-world-up", c1.up.every((v, i) => Math.abs(v - [0, 1, 0][i]) < 1e-9), `plan camera up ${JSON.stringify(c1.up)}; the controls were built with +Y up and keep their axis from it`);
    record("S1", "plan-reads-north-up", m1.northDot > 0.99, `the plan's screen-up points ${f(m1.northDot)} of the way to north (-Z)`);
    record("S1", "plan-camera-is-a-hair-south-of-the-pole", m1.polarDeg > 0.05 && m1.polarDeg < 1.5, `the plan camera is ${f(m1.polarDeg, 3)} degrees from straight above`);
    await shot(page, evidence, walk, "S1-plan-pressed");

    // 40 degrees from the top, four spins; then 75 degrees, four spins
    const t40 = await tiltTo(page, 30, 50, record, "T40");
    await shot(page, evidence, walk, "T40-tilted");
    await fourSpins(page, evidence, walk, record, "T40", `Plan, tilted ${f(t40.polarDeg, 0)} degrees`, "T40");
    const t75 = await tiltTo(page, 65, 82, record, "T75");
    await fourSpins(page, evidence, walk, record, "T75", `Plan, tilted ${f(t75.polarDeg, 0)} degrees`, "T75");

    // keyboard orbit in Plan: Shift+arrows, 15 presses is a quarter turn
    await page.locator(SEL).first().focus(); await page.waitForTimeout(250);
    for (let i = 0; i < 15; i++) { await page.keyboard.press("Shift+ArrowLeft"); await page.waitForTimeout(60); }
    const ck = await settledCamera(page);
    levelChecks(record, "K1", "after fifteen Shift+ArrowLeft presses in Plan", ck);
    await shot(page, evidence, walk, "K1-keyboard-spin");

    // Isometric is untouched (control): level at every spin as before
    await pill(page, "Isometric").click(); await page.waitForTimeout(900);
    const ci = await settledCamera(page);
    record("I1", "isometric-camera-up-is-world-up", ci.plan === false && ci.up.every((v, i) => Math.abs(v - [0, 1, 0][i]) < 1e-9), `plan ${ci.plan}, up ${JSON.stringify(ci.up)}`);
    await tiltTo(page, 20, 80, record, "I1");
    await fourSpins(page, evidence, walk, record, "I1", "Isometric", null);

    // A recorded Plan view from before the fix (up = (0, 0, -1), camera straight above): record in Plan, rewrite the stored record the old way, have the app read it back through its own
    // loader, then Restore camera in Model with a real click. (A framing record does not survive a reload at all: the app calls it a trace of an earlier session; see
    // diagnostic-framing-record-stale-after-reload.json. That is not this change, so the restore is done in the same session.)
    await pill(page, "Plan").click(); await page.waitForTimeout(900);
    await goRenders(page);
    await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(900);
    const stored = await page.evaluate(async () => {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record:v2:")); if (keys.length !== 1) return { keys: keys.length };
      const record = JSON.parse(localStorage.getItem(keys[0])), c = record.camera;
      if (!c) return { keys: 1, shape: Object.keys(record) };
      const target = c.target, dist = Math.hypot(c.position[0] - target[0], c.position[1] - target[1], c.position[2] - target[2]);
      const wasUp = c.up;
      c.position = [target[0], target[1] + dist, target[2]]; c.up = [0, 0, -1];
      localStorage.setItem(keys[0], JSON.stringify(record));
      // The session still holds the record just made (its camera is the new Plan pose), and the loader answers from the session first. A session that starts fresh reads the stored copy:
      // the drawing is told it is another source, which drops the session's copy and leaves the stored one untouched, then the loader reads the storage as it would after a reload.
      const { useStudio } = await import("/src/studio/store.ts"), snap = await import("/src/studio/modelViewSnapshot.ts");
      const job = useStudio.getState().job, doc = job.documents.find((d) => d.id === job.activeDocumentId);
      snap.invalidateModelViews(job.id, doc.id, "f".repeat(64));
      const sessionAfterForget = snap.recordedModelView();
      const loaded = snap.loadRecordedModelView(job.id, doc.id, doc.sha256);
      return { keys: 1, distance: dist, recordedUp: wasUp, wrote: { position: c.position, up: c.up }, sessionAfterForget: sessionAfterForget === null ? "forgotten" : "still there", loadedUp: loaded?.camera.up ?? null, loadedScene: loaded?.sceneId ?? null };
    });
    record("R0", "the-app-read-an-old-plan-record-back", stored.keys === 1 && stored.sessionAfterForget === "forgotten" && Array.isArray(stored.loadedUp) && stored.loadedUp.join(",") === "0,0,-1", `record made in the new Plan view (up ${JSON.stringify(stored.recordedUp)}), rewritten as an old Plan view in storage, session forgot its copy, the app's loader read the stored one: ${JSON.stringify(stored).slice(0, 420)}`);
    await goRenders(page);
    await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
    await page.waitForFunction((re) => new RegExp(re, "i").test(document.querySelector("section.live-wireframe h2.kicker")?.textContent ?? ""), mode.kicker.source, { timeout: 150000 }); await page.waitForTimeout(5000);
    await scrollCanvasIntoView(page, SEL);
    const cr = await settledCamera(page), mr = metrics(cr);
    const staleNote = await page.evaluate(() => document.body.innerText.includes("earlier trace of this drawing"));
    evidence.observations.push({ viewport: walk.name, stage: "R1", id: "restore-note", detail: `the page ${staleNote ? "SAYS" : "does not say"} that the saved view was taken of an earlier trace; scene now ${cr.scene}, plan ${cr.plan}` });
    record("R1", "app-accepted-the-saved-view", !staleNote || mode.id === "framing", `the page ${staleNote ? "says the saved view is of an earlier trace" : "took the saved view"} (${mode.id})`);
    if (staleNote) {
      // The app judges a saved framing view "taken of an earlier trace" (the scene digest carries the model revision, which is not the same when the viewer is opened again) and leaves the
      // camera as it was, so there is nothing to restore in this mode. That is the app's own rule and is not changed here; the restore is proved in the plan trace, which shares restoreCamera.
      evidence.observations.push({ viewport: walk.name, stage: "R1", id: "restore-refused-by-the-app", detail: `scene ${cr.scene}: the page refuses the saved view as an earlier trace and leaves the camera at plan ${cr.plan}; restore is proved in plan-trace mode (same restoreCamera)` });
    } else {
      record("R1", "restored-camera-up-is-world-up", cr.up.every((v, i) => Math.abs(v - [0, 1, 0][i]) < 1e-9), `restored up ${JSON.stringify(cr.up)} (the stored record said [0,0,-1])`);
      record("R1", "restored-plan-reads-north-up", mr.northDot > 0.99 && cr.plan === true, `the restored plan's screen-up points ${f(mr.northDot)} of the way to north; plan ${cr.plan}`);
      record("R1", "restored-camera-is-still-above-the-model", mr.polarDeg < 1.5 && Math.abs(mr.distance - stored.distance) < 0.01 * stored.distance, `${f(mr.polarDeg, 3)} degrees from straight above, ${f(mr.distance, 2)} units away (recorded ${f(stored.distance, 2)})`);
      await shot(page, evidence, walk, "R1-old-plan-record-restored");
      const tr = await tiltTo(page, 30, 50, record, "R2");
      await fourSpins(page, evidence, walk, record, "R2", `restored old Plan view, tilted ${f(tr.polarDeg, 0)} degrees`, "R2");
    }
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.fix-plan-camera/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/planCameraPose.ts"], fixtures: { plan: "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf", framing: "proof/growth/2026-10-30-framing-junction-studs/fixture/Synthetic-Junction-Inside-90.pdf" } });
evidence.observations = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) for (const mode of MODES.filter((m) => !onlyMode || m.id === onlyMode)) { console.log(`--- ${vp.name} / ${mode.id}`); await walkOne(browser, vp, mode, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, lookOnlyObservations: evidence.observations.length, lookOnlyNotes: evidence.observations.filter((o) => o.pass === false).length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.runs = evidence.runs.map((w) => ({ name: w.name, viewport: w.viewport, checks: w.checks.length, passed: w.checks.filter((c) => c.pass).length }));
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser", `plan-orbit-${tag}${only ? "-" + only : ""}${onlyMode ? "-" + onlyMode : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`plan-orbit ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (look-only notes: ${evidence.summary.lookOnlyNotes} of ${evidence.summary.lookOnlyObservations})`);
for (const x of failed) console.log("  FAIL", x.viewport, `${x.stage}:${x.id}`);
process.exit(evidence.result === "PASS" ? 0 : 1);
