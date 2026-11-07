// Batch fix (a): does a section that removes geometry also remove its shadow in the Design 3D view?
// The synthetic R-03 design is restored through the real Restore control, then cut twice: a plane typed into the control (axis Y, negative side, -0.075 m:
// inside the slab, so the whole wall ring goes) and a six-face section box whose Y maximum face is dragged by a real pointer to about 1.5 m.
// After each cut the canvas is read pixel by pixel and compared with an independent ray caster (journey-geometry.mjs, a copy of the R-03 package's; no app
// code): the ground pixels the sun reaches in the CUT design but not in the uncut one ("ghost" pixels, shaded only by walls the cut removed) must be drawn
// as bright as ground the sun reaches in both; ground the cut design still shades must stay dark (so the fix may not simply switch shadows off); and the
// uncut view must still show its shadows. Soft checks: a failed check is recorded and the run goes on.
//   node clip-shadows-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet]
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, viewports, makeEvidence, sha } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { DESIGN, makeCamera, designSolids, designCentre, keepPlanes, castRay, sunVisible } from "./journey-geometry.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const sizes = only ? viewports.filter((v) => v.name.startsWith(only)) : viewports;
const CANVAS = 'canvas[aria-label="Live architectural 3D model"]';
const FIXTURE = join(packageDir, "fixture", "r03-section-design.json");
const shotDir = join(packageDir, "runs", tag);
mkdirSync(shotDir, { recursive: true });

const { centre: CENTRE, groundY: GROUND_Y } = designCentre();
const SOLIDS = designSolids();
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const readCanvas = (page) => page.evaluate((sel) => {
  const c = document.querySelector(sel), o = document.createElement("canvas");
  o.width = c.width; o.height = c.height;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data; let bin = ""; const chunk = 0x8000;
  for (let i = 0; i < d.length; i += chunk) bin += String.fromCharCode.apply(null, d.subarray(i, i + chunk));
  return { w: c.width, h: c.height, cam: c.dataset.cameraPosition, caps: Number(c.dataset.sectionCapCount ?? -1), ids: JSON.parse(c.dataset.visibleObjectIds ?? "[]"), frame: Number(c.dataset.frameCount ?? 0), b64: btoa(bin) };
}, CANVAS).then((r) => ({ ...r, rgba: Buffer.from(r.b64, "base64"), P: r.cam.split(",").map(Number), b64: undefined }));
async function settledSnapshot(page) {
  await page.waitForTimeout(450);
  let previous = await readCanvas(page);
  for (let attempt = 0; attempt < 14; attempt++) {
    await page.waitForTimeout(220);
    const next = await readCanvas(page);
    if (next.frame === previous.frame && Buffer.compare(next.rgba, previous.rgba) === 0 && next.cam === previous.cam) return next;
    previous = next;
  }
  return previous;
}

/** Ground pixels of one frame, each with what the independent model says about the sun there in the uncut design and in the cut design. */
function groundSamples(snap, section) {
  const cam = makeCamera({ position: snap.P, target: CENTRE, width: snap.w, height: snap.h }), keep = keepPlanes(section), out = [];
  const state = (keepSet, p) => {
    // lit: every offset ray to the sun is free; shadow: every offset ray is blocked; anything else is the soft edge and is left out
    const L = (() => { const l = Math.hypot(-12, 22, 15); return [-12 / l, 22 / l, 15 / l]; })();
    let blocked = 0, total = 0;
    for (const [dx, dz] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) {
      total++;
      const o = [p[0] + dx, p[1] + 0.004, p[2] + dz];
      if (castRay(SOLIDS, keepSet, { o, d: L }, -1e9).t !== Infinity) blocked++;
    }
    return blocked === 0 ? "lit" : blocked === total ? "shadow" : "edge";
  };
  for (let j = 4; j < snap.h - 4; j += 2) for (let i = 4; i < snap.w - 4; i += 2) {
    const ray = cam.ray(i, j), hit = castRay(SOLIDS, keep, ray, GROUND_Y);
    if (hit.id !== "ground") continue;
    // stable: the same surface 3 px away in the four directions (not at the edge of a drawn object)
    let stable = true;
    for (const [di, dj] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (castRay(SOLIDS, keep, cam.ray(i + di, j + dj), GROUND_Y).id !== "ground") { stable = false; break; }
    if (!stable) continue;
    const p = hit.point, k = (j * snap.w + i) * 4;
    out.push({ lum: lum(snap.rgba[k], snap.rgba[k + 1], snap.rgba[k + 2]), cut: state(keep, p), uncut: state([], p) });
  }
  return out;
}
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);

function makeRecorder(evidence, walk) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    evidence.checks.push({ viewport: walk.name, stage, id, pass: !!pass, detail });
    console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name.split("-")[0]} ${stage} ${id}: ${detail}`);
    return !!pass;
  };
}

async function openDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).click()]);
  await chooser.setFiles({ name: "r03-section-design.json", mimeType: "application/json", buffer: readFileSync(FIXTURE) });
  await page.getByRole("button", { name: "Confirm design change" }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Confirm design change" }).click();
  await page.waitForFunction((sel) => { const c = document.querySelector(sel); return c && c.dataset.projectRevision && Number(c.dataset.meshCount) > 5 && Number(c.dataset.frameCount) > 1; }, CANVAS, { timeout: 60000 });
  await page.waitForTimeout(1500);
}
const controls = (page) => page.locator('[data-testid="architect-model-sections"] [data-testid="model-sections"]');
async function openControls(page) { const c = controls(page); await c.scrollIntoViewIfNeeded(); if (!(await c.evaluate((e) => e.open))) await c.locator("summary").click(); }
const showCanvas = async (page) => { await page.locator(CANVAS).scrollIntoViewIfNeeded(); await page.waitForTimeout(350); };
async function readBox(page) {
  const read = async (axis, face) => Number(await page.locator(`input[type="number"][aria-label^="Section box ${axis} ${face} face in "]`).inputValue());
  return { min: [await read("X", "minimum"), await read("Y", "minimum"), await read("Z", "minimum")], max: [await read("X", "maximum"), await read("Y", "maximum"), await read("Z", "maximum")] };
}
async function dragRange(page, input, fraction) {
  await input.scrollIntoViewIfNeeded();
  const box = await input.boundingBox(), current = await input.evaluate((e) => ({ min: Number(e.min), max: Number(e.max), value: Number(e.value) }));
  const inset = Math.min(10, box.width / 8), y = box.y + box.height / 2;
  const startX = box.x + inset + ((current.value - current.min) / (current.max - current.min)) * (box.width - inset * 2);
  const targetX = box.x + inset + fraction * (box.width - inset * 2);
  await page.mouse.move(startX, y); await page.mouse.down(); await page.mouse.move(targetX, y, { steps: 14 }); await page.mouse.up();
  await page.waitForTimeout(450);
}
async function shot(page, evidence, walk, name) {
  const path = join(shotDir, `${name}-${walk.name}.png`);
  const bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${name}-${walk.name}.png`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}

const GHOST_MAX_GAP = 2.0, SHADOW_MIN_GAP = 10;
function shadowChecks(record, stage, snap, section, label, { minGhost = 300, expectStillShaded = true } = {}) {
  const samples = groundSamples(snap, section);
  const litBoth = samples.filter((s) => s.cut === "lit" && s.uncut === "lit"), ghost = samples.filter((s) => s.cut === "lit" && s.uncut === "shadow"), stillShaded = samples.filter((s) => s.cut === "shadow");
  const litMean = mean(litBoth.map((s) => s.lum)), ghostMean = mean(ghost.map((s) => s.lum)), shadeMean = mean(stillShaded.map((s) => s.lum));
  record(stage, "ghost-samples-exist", ghost.length >= minGhost && litBoth.length >= 300, `${label}: ${ghost.length} ground samples the sun reaches only because the cut removed the walls that shaded them, ${litBoth.length} reached either way`);
  record(stage, "removed-walls-cast-no-shadow", ghost.length >= minGhost && litMean - ghostMean <= GHOST_MAX_GAP, `${label}: ground the cut leaves in the sun is drawn at luminance ${ghostMean.toFixed(1)} where the removed walls used to shade it, against ${litMean.toFixed(1)} for ground that was always in the sun (gap ${(litMean - ghostMean).toFixed(1)}, allowed ${GHOST_MAX_GAP})`);
  if (expectStillShaded) record(stage, "remaining-geometry-still-shades", stillShaded.length >= 150 && litMean - shadeMean >= SHADOW_MIN_GAP, `${label}: ${stillShaded.length} ground samples the cut design still shades are drawn at ${shadeMean.toFixed(1)} against ${litMean.toFixed(1)} in the sun (a shadow switched off altogether would fail here)`);
  return { ghostMean, litMean, shadeMean, ghost: ghost.length };
}

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk);
  try {
    await openDesign(page);
    await showCanvas(page);
    const header = await page.evaluate(() => document.body.innerText);
    record("setup", "design-restored", /4 walls\s*.\s*2 openings\s*.\s*1 levels/.test(header) && header.includes("R-03 section fixture (synthetic)"), "the Design header names the restored synthetic design");
    const A0 = await settledSnapshot(page);
    const expectedIds = [...DESIGN.walls.map((w) => w.id), "door-d01", DESIGN.slab.id].sort();
    record("setup", "uncut-state", A0.caps === 0 && JSON.stringify(A0.ids) === JSON.stringify(expectedIds), `uncut: ${A0.caps} cap surfaces; objects ${A0.ids.join(", ")}`);
    const want = [0.85, 0.85, 1.15], wl = Math.hypot(...want), dir = A0.P.map((v, i) => v - CENTRE[i]), len = Math.hypot(...dir);
    record("setup", "camera-on-the-fit-ray", dir.every((v, i) => Math.abs(v / len - want[i] / wl) < 1e-4), `camera ${A0.P.map((v) => v.toFixed(3)).join(",")} is on the Fit ray (the independent camera model assumes it)`);
    // 1. the uncut view keeps its shadows
    const gUncut = groundSamples(A0, null), uncutLit = gUncut.filter((s) => s.uncut === "lit"), uncutShade = gUncut.filter((s) => s.uncut === "shadow");
    record("U0", "uncut-shadows-kept", uncutShade.length >= 300 && mean(uncutLit.map((s) => s.lum)) - mean(uncutShade.map((s) => s.lum)) >= SHADOW_MIN_GAP, `uncut: ${uncutShade.length} shaded ground samples at ${mean(uncutShade.map((s) => s.lum)).toFixed(1)} against ${uncutLit.length} lit at ${mean(uncutLit.map((s) => s.lum)).toFixed(1)}`);
    await shot(page, evidence, walk, "U0-uncut");

    // 2. a plane typed into the control: axis Y, negative side kept, -0.075 m (inside the slab: every wall and the door are removed)
    await openControls(page);
    await page.getByLabel("Enable single section plane", { exact: true }).check();
    await page.getByLabel("Section plane axis", { exact: true }).selectOption("y");
    await page.getByLabel("Section plane kept side", { exact: true }).selectOption("negative");
    const planeInput = page.locator('input[type="number"][aria-label^="Section plane position in "]');
    await planeInput.fill("-0.075"); await planeInput.press("Enter");
    await showCanvas(page);
    const sP = await settledSnapshot(page), sectionP = { plane: { axis: 1, offset: -0.075, keep: "negative" } };
    record("P1", "cut-is-made", sP.caps > 0 && JSON.stringify(sP.ids) === JSON.stringify(expectedIds), `the viewer reports ${sP.caps} cap surfaces and still draws the six objects`);
    const rP = shadowChecks(record, "P1", sP, sectionP, "plane at -0.075 m", { expectStillShaded: false }); // nothing but the slab is left, and it shades no bare ground
    evidence.readings.push({ viewport: walk.name, stage: "P1", ...rP });
    await shot(page, evidence, walk, "P1-plane-minus-0.075");

    // 3. a six-face section box, its Y maximum face dragged by a real pointer to about 1.5 m
    await page.getByLabel("Enable single section plane", { exact: true }).uncheck();
    await page.getByLabel("Enable six-face section box", { exact: true }).check();
    const bounds = await readBox(page);
    await dragRange(page, page.locator('input[type="range"][aria-label^="Drag Y max section face in "]'), (1.5 - bounds.min[1]) / (bounds.max[1] - bounds.min[1]));
    const box = await readBox(page);
    await showCanvas(page);
    const sB = await settledSnapshot(page), sectionB = { box: { min: box.min, max: box.max } };
    record("B1", "box-drag-moved", box.max[1] > 1.3 && box.max[1] < 1.7 && Math.abs(box.min[1] - bounds.min[1]) < 1e-9, `the real drag left the Y maximum face at ${box.max[1]} m (expected about 1.5); the other five faces stay at the model bounds`);
    record("B1", "cut-is-made", sB.caps > 0 && JSON.stringify(sB.ids) === JSON.stringify(expectedIds), `the viewer reports ${sB.caps} cap surfaces and still draws the six objects`);
    const rB = shadowChecks(record, "B1", sB, sectionB, `box Y maximum face at ${box.max[1]} m`, { minGhost: 100 });
    evidence.readings.push({ viewport: walk.name, stage: "B1", ...rB });
    await shot(page, evidence, walk, "B1-box-y-max-dragged");
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 400) : "no page errors or console errors");
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.fix3d.clip-shadows/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/architect/Architect3D.tsx"], fixtures: { design: "proof/growth/2026-11-07-fix-3d-batch/fixture/r03-section-design.json" } });
evidence.readings = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.runs = evidence.runs.map((w) => ({ name: w.name, viewport: w.viewport, checks: w.checks.length, passed: w.checks.filter((c) => c.pass).length }));
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser", `clip-shadows-${tag}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`clip-shadows ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass`);
for (const f of failed) console.log("  FAIL", f.viewport.split("-")[0], `${f.stage}:${f.id}`);
process.exit(evidence.result === "PASS" ? 0 : 1);
