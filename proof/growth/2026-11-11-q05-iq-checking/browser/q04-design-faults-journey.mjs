// COPY of proof/growth/2026-11-09-q04-model-geometry-analysis/browser-new/q04-design-faults-journey.mjs, changed in ONE place: stage S6. Before the wall-solids fix S6 was an observation that the panel said nothing about two overlaps off one line;
// after the fix S6 is five checks (with a reload between the restore and the read) that the panel lists both with the numbers of the arithmetic written in this file. Stages S1 to S5 are unchanged (their checks are the evidence that the fix left every older finding alone).
// Q-04 "Model geometry validation": "Invalid solids, overlaps and missing faces are detected and explained."
// Synthetic designs with faults the loader ACCEPTS are put into the app through the real Restore control (a file chooser and the Confirm button), then Checks > Review issues is read:
// the kinds of finding, the elements named, the numbers quoted (against arithmetic written HERE from the fixture's own numbers, not read from the app) and the instruction each one gives.
// A RELOAD sits between putting the faulty design in and reading the check; the damage is then repaired through Restore and the panel goes quiet. Faults the check is not built to see
// (walls that overlap as solids without lying on one line) and what the Model viewer's mesh check says about the same design are recorded as observations, not as passes.
//   node q04-design-faults-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone]
// phone 390x844 is a look only (checks recorded as observations).
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, makeEvidence, openDrawing, repoRootOf, SYNTHETIC_SVG, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { goToVisualise3D } from "../../2026-10-25-r08-record-restore/browser/button-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const shotDir = join(packageDir, "runs", tag);
mkdirSync(shotDir, { recursive: true });
const fixture = (name) => JSON.parse(readFileSync(join(packageDir, "fixture", name), "utf8"));
const fixtureBytes = (name) => readFileSync(join(packageDir, "fixture", name));
const SOUND = fixture("q04-sound.json"), DAMAGED = fixture("q04-damaged.json"), OFFSET = fixture("q04-offset-overlap.json"), EXPECTED = fixture("expected.json");

// ------------------------------------------------------------------ the arithmetic that says what is wrong in a fixture (plain numbers, no app code)
const m2 = (v) => v.toFixed(2);
const len = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
function wallFaults(walls) {
  const out = [];
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
    const a = walls[i], b = walls[j], ends = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1;
    const same = (ends(a.a, b.a) && ends(a.b, b.b)) || (ends(a.a, b.b) && ends(a.b, b.a));
    const ux = (a.b[0] - a.a[0]) / len(a), uy = (a.b[1] - a.a[1]) / len(a);
    const t = (p) => (p[0] - a.a[0]) * ux + (p[1] - a.a[1]) * uy, off = (p) => Math.abs((p[0] - a.a[0]) * uy - (p[1] - a.a[1]) * ux);
    let overlap = 0;
    if (same) overlap = len(a);
    else if (off(b.a) <= 1 && off(b.b) <= 1) { const lo = Math.max(0, Math.min(t(b.a), t(b.b))), hi = Math.min(len(a), Math.max(t(b.a), t(b.b))); overlap = Math.max(0, hi - lo); }
    if (overlap <= 1) continue;
    const listed = (len(a) * a.height + len(b) * b.height) / 1e6, drawn = listed - overlap * Math.min(a.height, b.height) / 1e6;
    out.push({ kind: same ? "duplicate-wall" : "overlapping-walls", names: [a.name, b.name], overlapMm: overlap, listed, drawn });
  }
  return out;
}
function slabFaults(slabs) {
  const box = (s) => ({ x0: Math.min(...s.points.map((p) => p[0])), x1: Math.max(...s.points.map((p) => p[0])), y0: Math.min(...s.points.map((p) => p[1])), y1: Math.max(...s.points.map((p) => p[1])) });
  const out = [];
  for (let i = 0; i < slabs.length; i++) for (let j = i + 1; j < slabs.length; j++) {
    const a = box(slabs[i]), b = box(slabs[j]), w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (w <= 0 || h <= 0) continue;
    const area = (r) => (r.x1 - r.x0) * (r.y1 - r.y0) / 1e6, overlap = w * h / 1e6;
    out.push({ kind: "overlapping-slabs", names: [slabs[i].name, slabs[j].name], overlapM2: overlap, listedA: area(a), listedB: area(b), covered: area(a) + area(b) - overlap });
  }
  return out;
}
/** Walls that share volume without lying on one line (what the check is not built to see): the strip they share in plan, from the two centre lines and thicknesses. */
function sharedStrips(walls) {
  const th = (w) => w.layers.reduce((s, l) => s + l.thickness, 0), out = [];
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
    const a = walls[i], b = walls[j];
    const ux = (a.b[0] - a.a[0]) / len(a), uy = (a.b[1] - a.a[1]) / len(a);
    const parallel = Math.abs((b.b[0] - b.a[0]) * uy - (b.b[1] - b.a[1]) * ux) / len(b) < 1e-6;
    if (!parallel) continue;
    const dist = Math.abs((b.a[0] - a.a[0]) * uy - (b.a[1] - a.a[1]) * ux), width = (th(a) + th(b)) / 2 - dist;
    if (width <= 1e-6 || dist <= 1) continue;
    const t0 = Math.max(0, Math.min((b.a[0] - a.a[0]) * ux + (b.a[1] - a.a[1]) * uy, (b.b[0] - a.a[0]) * ux + (b.b[1] - a.a[1]) * uy)), t1 = Math.min(len(a), Math.max((b.a[0] - a.a[0]) * ux + (b.a[1] - a.a[1]) * uy, (b.b[0] - a.a[0]) * ux + (b.b[1] - a.a[1]) * uy));
    if (t1 - t0 <= 1) continue;
    out.push({ names: [a.name, b.name], sharedWidthMm: Math.min(width, th(a), th(b)), lengthMm: t1 - t0, sharedM2InPlan: Math.min(width, th(a), th(b)) * (t1 - t0) / 1e6 });
  }
  return out;
}

// ------------------------------------------------------------------ driving the page
const panel = (page) => page.locator('section[aria-label="Design model check"]');
const openReview = async (page) => {
  await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Review issues", exact: true }).first().click(); await page.waitForTimeout(3200);
};
const gotoDesign = async (page) => {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
};
const D = 'canvas[aria-label="Live architectural 3D model"]';
const waitDesignCanvas = (page) => page.waitForFunction((sel) => { const c = document.querySelector(sel); return c && c.dataset.projectRevision && Number(c.dataset.meshCount) > 3 && Number(c.dataset.frameCount) > 1; }, D, { timeout: 90000 });
async function restoreDesign(page, file) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).click()]);
  await chooser.setFiles({ name: file, mimeType: "application/json", buffer: fixtureBytes(file) });
  await page.getByRole("button", { name: "Confirm design change" }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Confirm design change" }).click();
  await waitDesignCanvas(page); await page.waitForTimeout(1500);
}
const reloadApp = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); };
/** What the panel says, as a person reads it: the count line and every finding (code and words). */
async function readPanel(page) {
  return page.evaluate(() => {
    const root = document.querySelector('section[aria-label="Design model check"]');
    if (!root) return null;
    const lines = [...root.querySelectorAll(":scope > p")].map((p) => p.textContent.trim());
    return { count: lines[0] ?? "", findings: [...root.querySelectorAll("li[data-model-issue]")].map((li) => ({ code: li.getAttribute("data-model-issue"), text: li.textContent.trim() })), refusals: [...root.querySelectorAll("li[data-model-refusal]")].length };
  });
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
const observe = (evidence, walk, stage, id, data, says) => { evidence.observations.push({ viewport: walk.name, stage, id, data, says }); console.log(`  obs  ${walk.name} ${stage} ${id}: ${says}`); };
async function shot(page, evidence, walk, name, locator) {
  const file = `${walk.name}-${name}.png`, path = join(shotDir, file);
  const bytes = locator ? await locator.screenshot({ path }) : await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}
const showPanel = async (page) => { await panel(page).evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(400); };

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  const wallF = wallFaults(DAMAGED.walls), slabF = slabFaults(DAMAGED.slabs);
  const wantDup = wallF.find((x) => x.kind === "duplicate-wall"), wantOverlap = wallF.find((x) => x.kind === "overlapping-walls"), wantSlab = slabF[0];
  try {
    // ---------------------------------------------------------------- S0 setup, S1 a sound design
    await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);
    await gotoDesign(page);
    await restoreDesign(page, "q04-sound.json");
    await openReview(page); await showPanel(page);
    const sound = await readPanel(page);
    record("S1", "a-sound-design-reports-no-problems", !!sound && sound.findings.length === 0 && new RegExp(`No problems found in ${SOUND.walls.length} walls and ${SOUND.roomTags.length} rooms`).test(sound.count), `the panel says "${sound?.count}" with ${sound?.findings.length} findings`);
    await shot(page, evidence, walk, "S1-sound-design");

    // ---------------------------------------------------------------- S2 the faulty design goes in through the real Restore control
    await gotoDesign(page);
    await restoreDesign(page, "q04-damaged.json");
    const header = await page.evaluate(() => document.body.innerText);
    record("S2", "the-faulty-design-is-the-one-in-the-app", header.includes(DAMAGED.name) && new RegExp(`${DAMAGED.walls.length} walls`).test(header), `the Design header names ${DAMAGED.name} and ${DAMAGED.walls.length} walls`);

    // ---------------------------------------------------------------- S3 a RELOAD, then the check
    await reloadApp(page);
    await openReview(page); await showPanel(page);
    const after = await readPanel(page);
    const kinds = after?.findings.map((f) => f.code) ?? [];
    record("S3", "count-line-says-four-problems", !!after && new RegExp(`4 problems found in ${DAMAGED.walls.length} walls and ${DAMAGED.roomTags.length} rooms`).test(after.count), `the panel says "${after?.count}"`);
    record("S3", "the-four-kinds-are-listed", JSON.stringify([...kinds].sort()) === JSON.stringify(["duplicate-wall", "overlapping-slabs", "overlapping-walls", "room-not-enclosed"]), `findings: ${kinds.join(", ")}`);
    const by = (code) => after?.findings.find((f) => f.code === code)?.text ?? "";
    const dup = by("duplicate-wall"), ovl = by("overlapping-walls"), open = by("room-not-enclosed"), slab = by("overlapping-slabs");
    record("S3", "duplicate-names-both-walls-and-says-what-to-do", wantDup.names.every((n) => dup.includes(`"${n}"`)) && /same two points/.test(dup) && /Delete one/.test(dup), `names ${JSON.stringify(wantDup.names)}; "${dup.slice(0, 110)}..."`);
    record("S3", "duplicate-numbers-equal-the-arithmetic", dup.includes(`adds ${m2(wantDup.listed)} m2 of wall face where ${m2(wantDup.drawn)} m2 is drawn`), `arithmetic: ${m2(wantDup.listed)} m2 listed, ${m2(wantDup.drawn)} m2 drawn (overlap ${wantDup.overlapMm} mm)`);
    record("S3", "overlap-names-both-walls-and-the-length", wantOverlap.names.every((n) => ovl.includes(`"${n}"`)) && ovl.includes(`overlap for ${Math.round(wantOverlap.overlapMm)} mm`) && /Shorten one/.test(ovl), `names ${JSON.stringify(wantOverlap.names)}, overlap ${Math.round(wantOverlap.overlapMm)} mm`);
    record("S3", "overlap-numbers-equal-the-arithmetic", ovl.includes(`adds ${m2(wantOverlap.listed)} m2 of wall face where ${m2(wantOverlap.drawn)} m2 is drawn`), `arithmetic: ${m2(wantOverlap.listed)} m2 listed, ${m2(wantOverlap.drawn)} m2 drawn`);
    record("S3", "open-room-names-the-room-the-break-and-the-gap", /"STUDIO"/.test(open) && /not enclosed/.test(open) && open.includes(`${EXPECTED.openCorner.gapMm} mm from the centre line`) && open.includes(`${EXPECTED.openCorner.clearMm} mm clear of its face`) && /Join them/.test(open), `gap ${EXPECTED.openCorner.gapMm} mm, clear ${EXPECTED.openCorner.clearMm} mm (250 less half of the 200 mm wall)`);
    record("S3", "slab-overlap-names-both-slabs-and-the-areas", wantSlab.names.every((n) => slab.includes(`"${n}"`)) && slab.includes(`overlap over ${m2(wantSlab.overlapM2)} m2`) && slab.includes(`list ${m2(wantSlab.listedA)} m2 and ${m2(wantSlab.listedB)} m2`) && slab.includes(`cover ${m2(wantSlab.covered)} m2`) && /Trim one/.test(slab), `overlap ${m2(wantSlab.overlapM2)} m2, listed ${m2(wantSlab.listedA)} and ${m2(wantSlab.listedB)}, covered ${m2(wantSlab.covered)}`);
    record("S3", "every-finding-says-what-to-do", after?.findings.every((f) => /(Delete one|Shorten one|Join them|Trim one|Close the walls)/.test(f.text)), `every one of the ${after?.findings.length} messages carries an instruction (${after?.findings.map((f) => f.text.match(/(Delete one|Shorten one|Join them|Trim one|Close the walls)/)?.[1]).join(", ")})`);
    await shot(page, evidence, walk, "S3-faults-listed-after-reload");

    // ---------------------------------------------------------------- S4 what the Model viewer's mesh check says about the same faulty design (observation)
    await goToVisualise3D(page);
    const show = page.getByTestId("show-design-in-viewer");
    if (await show.count()) {
      await show.scrollIntoViewIfNeeded(); await show.click();
      await page.locator(".building-canvas canvas").first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3500);
      const integrity = page.getByTestId("model-integrity-controls");
      if (await integrity.count()) {
        await integrity.scrollIntoViewIfNeeded(); await integrity.getByRole("button", { name: "Check mesh", exact: true }).click(); await page.waitForTimeout(2500);
        const mesh = await page.evaluate(() => ({ status: [...document.querySelectorAll('[data-testid="model-integrity-results"] [role="status"]')].map((e) => e.textContent.trim()), findings: [...document.querySelectorAll('[data-testid="model-integrity-finding"]')].map((e) => ({ kind: e.getAttribute("data-finding-kind"), text: e.querySelector("p")?.textContent?.trim() })) }));
        observe(evidence, walk, "S4", "mesh-check-on-the-faulty-design", mesh, `Check mesh on the faulty design in the Model viewer: ${mesh.findings.length} findings (${mesh.findings.map((x) => x.kind).join(", ") || "none"}); ${mesh.status.join(" | ").slice(0, 160)}`);
        await integrity.scrollIntoViewIfNeeded(); await shot(page, evidence, walk, "S4-mesh-check-on-the-faulty-design");
      } else observe(evidence, walk, "S4", "mesh-check-on-the-faulty-design", null, "the Model viewer shows no Geometry integrity check for the authored design");
    } else observe(evidence, walk, "S4", "mesh-check-on-the-faulty-design", null, "Show my design is not offered");

    // ---------------------------------------------------------------- S5 the damage is repaired through Restore and the panel goes quiet; a reload keeps it quiet
    await gotoDesign(page);
    await restoreDesign(page, "q04-sound.json");
    await reloadApp(page);
    await openReview(page); await showPanel(page);
    const repaired = await readPanel(page);
    record("S5", "after-the-repair-and-a-reload-the-panel-is-quiet", !!repaired && repaired.findings.length === 0 && /No problems found/.test(repaired.count), `the panel says "${repaired?.count}" with ${repaired?.findings.length} findings`);
    await shot(page, evidence, walk, "S5-repaired");

    // ---------------------------------------------------------------- S6 (changed after the wall-solids fix) overlaps off one line: before the fix an observation that the panel said nothing, now two findings with the arithmetic's numbers
    await gotoDesign(page);
    await restoreDesign(page, "q04-offset-overlap.json");
    await reloadApp(page); // a reload between putting the design in and reading the check (added with the fix: the first run of the new S6 read the panel without one)
    await openReview(page); await showPanel(page);
    const offset = await readPanel(page), strips = sharedStrips(OFFSET.walls);
    record("S6", "the-arithmetic-finds-the-shared-volume-the-findings-rest-on", strips.length === 2 && strips.every((s) => s.sharedM2InPlan > 0.5), `${strips.length} pairs with shared strips in plan: ${strips.map((s) => m2(s.sharedM2InPlan) + " m2 over " + Math.round(s.lengthMm) + " mm").join(", ")}`);
    const solids = (offset?.findings ?? []).filter((f) => f.code === "overlapping-wall-solids");
    record("S6", "the-count-line-says-two-problems", !!offset && /^2 problems found in 6 walls and 1 rooms/.test(offset.count), `the panel says "${offset?.count}"`);
    record("S6", "both-findings-are-the-new-kind", offset?.findings.length === 2 && solids.length === 2, `findings: ${(offset?.findings ?? []).map((f) => f.code).join(", ")}`);
    record("S6", "each-finding-names-both-walls-and-quotes-the-arithmetic", strips.every((s) => solids.some((f) => s.names.every((n) => f.text.includes(`"${n}"`)) && f.text.includes(`share ${m2(s.sharedM2InPlan)} m2 of plan along ${Math.round(s.lengthMm)} mm`))), strips.map((s) => `${s.names.join(" / ")}: ${m2(s.sharedM2InPlan)} m2 over ${Math.round(s.lengthMm)} mm`).join("; ") + " against: " + solids.map((f) => f.text.slice(0, 150)).join(" || "));
    record("S6", "each-finding-says-what-to-do", solids.length === 2 && solids.every((f) => /Move one so their centre lines are at least 200 mm apart \(they then only touch\), or delete one\./.test(f.text)), `instructions: ${solids.map((f) => (f.text.match(/Move one[^.]*\./) ?? ["none"])[0]).join(" || ")}`);
    await shot(page, evidence, walk, "S6-offset-overlaps-reported");
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.q04-design-faults/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/architect/modelCheck.ts", "src/studio/architect/wallFootprintOverlap.ts", "src/studio/ModelCheckPanel.tsx", "src/studio/architect/geometry.ts", "src/studio/architect/model.ts"], fixtures: { sound: "proof/growth/2026-11-09-fix-wall-footprint-overlap/fixture/q04-sound.json", damaged: "proof/growth/2026-11-09-fix-wall-footprint-overlap/fixture/q04-damaged.json", offset: "proof/growth/2026-11-09-fix-wall-footprint-overlap/fixture/q04-offset-overlap.json" } });
evidence.observations = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, observations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `q04-design-faults-${tag}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`q04-design-faults ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
