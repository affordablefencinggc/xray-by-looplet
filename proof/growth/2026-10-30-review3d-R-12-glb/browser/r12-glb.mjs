// R-12 remaining boundary (w-services, 2026-10-30): an outside model file supplied by the person can be federated. Headless Playwright Chromium, desktop 1280x800 and tablet 834x1112, real clicks, typing and file choices.
// Model A is the demonstration design (shown in Visualise > 3D viewer with the "Show my design" button). Model B is a GLB made by hand (glb-fixture.mjs: a 5 x 2.4 x 3 m hall under a translated node and a 1 m plinth cube
// under a scaled, translated node; bounds (-3, 0, 0) to (6, 2.4, 5) m in the file's own metres), chosen with the file input of the Federate panel.
// 1. The file is read: B's identity is the SHA-256 of the file's bytes; the panel says its vertices and that its units are metres. A: "Design rev A", Architecture, origin (-6, 0, 4); B: "Hall issue 1", Structure,
//    origin (30, 0.5, -8), turned 90 degrees about Y. Calculate alignment: A's extents move by exactly its origin, B's equal the hand transform of the file's bounds (a quarter turn about Y sends (x, y, z) to (z, y, -x), then
//    + origin) = (30, 0.5, -14) to (35, 2.9, -5), the stated overlap or gap is the one between the hand-calculated boxes; the hall's far top corner (6, 2.4, 5) typed into Check a point lands at the hand-calculated
//    (35, 2.9, -14) m, the 3D view marks it on a drawn vertex of B, 0.000 m away, and B's amber is drawn round the marker.
// 2. Save alignment; reload; Show my design: the saved alignment is listed and says model B is not the model loaded in its place (the file is not kept); Use saved alignment says to choose the GLB again; the same file chosen
//    again brings back B's version, discipline, origin and rotation, the saved B reads "matches the model loaded now", the alignment is current, and the same point lands in the same place.
// 3. The same name with one millimetre more on the hall (a changed file) is chosen: the saved B reads "has changed since this alignment was saved" with both revisions.
// 4. A file that is not a GLB (an IFC text file) and a GLB that refers to a separate file are refused in words, and the model already chosen stays.
// --expect-red: each break is applied to the source in turn (restored afterwards); the run passes only if every viewport fails for every break.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { openDesignWithButton, showDesignWithButton } from "../../2026-10-25-r08-record-restore/browser/button-lib.mjs";
import { HALL, hallGlb } from "./glb-fixture.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8129/";
const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const S = "src/studio/";
const BREAKS = [
  { file: S + "glbFederation.ts", from: "world[8]! * z + world[12]!;", to: "world[8]! * z;", what: "a node's translation is not applied to the file's vertices" },
  { file: S + "glbFederation.ts", from: "sceneSha256 = await sha256Hex(bytes), name", to: "sceneSha256 = await sha256Hex(new TextEncoder().encode(fileName).buffer as ArrayBuffer), name", what: "the identity is of the file's name, not its bytes" },
  { file: S + "glbFederation.ts", from: "id: glbModelId(fileName), sceneSha256,", to: "id: glbModelId(fileName) + sceneSha256.slice(0, 8), sceneSha256,", what: "a changed file of the same name reads as another model" },
  { file: S + "glbFederation.ts", from: 'model: { units: "m", bounds: parsed.bounds', to: 'model: { units: "mm", bounds: parsed.bounds', what: "the file's units are taken as millimetres" },
  { file: S + "glbFederation.ts", from: "if (view.getUint32(0, true) !== MAGIC) throw Error(", to: "if (false) throw Error(", what: "a file that is not a GLB is not named as such" },
  { file: S + "ModelFederationControls.tsx", from: "const pending = pendingOtherForm.current?.modelId === read.id ? pendingOtherForm.current.form : null;", to: "const pending = null;", what: "a saved alignment's fields are not put back when its file is chosen again" },
];

const hall = hallGlb(), hallChanged = hallGlb({ hallLength: 5.001 }), hallExternal = hallGlb({ externalUri: true });
const FILE = "federation-hall.glb";
mkdirSync(join(packageDir, "fixtures"), { recursive: true });
for (const [name, bytes] of [[FILE, hall], ["federation-hall-changed.glb", hallChanged]]) writeFileSync(join(packageDir, "fixtures", name), bytes);
const hallSha = sha(hall), changedSha = sha(hallChanged);
assert.equal(hallSha, createHash("sha256").update(hall).digest("hex"));
const A_ORIGIN = [-6, 0, 4], B_ORIGIN = [30, 0.5, -8], B_ROTATION_Y = 90;
const turnY90 = ([x, y, z]) => [z, y, -x];
const place = (point) => turnY90(point).map((value, axis) => value + B_ORIGIN[axis]);
const KNOWN_LOCAL = HALL.farTopCorner, KNOWN_SHARED = place(KNOWN_LOCAL);
const lohi = [HALL.boundsMin, HALL.boundsMax];
const corners = [0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z) => place([lohi[x][0], lohi[y][1], lohi[z][2]]))));
const expectedB = { min: [0, 1, 2].map((axis) => Math.min(...corners.map((c) => c[axis]))), max: [0, 1, 2].map((axis) => Math.max(...corners.map((c) => c[axis]))) };
const evidence = { schema: "xray.r12.glb-federation/v1", baseUrl, mode: red ? "expect-red" : "green", startedAt: new Date().toISOString(),
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixtures: { hall: { file: "fixtures/" + FILE, sha256: hallSha, bytes: hall.length, bounds: { min: HALL.boundsMin, max: HALL.boundsMax }, farTopCorner: HALL.farTopCorner }, changed: { file: "fixtures/federation-hall-changed.glb", sha256: changedSha, bytes: hallChanged.length } },
  handCalculation: { aOrigin: A_ORIGIN, bOrigin: B_ORIGIN, bRotationDeg: [0, B_ROTATION_Y, 0], rule: "Rotation Y 90 sends (x, y, z) to (z, y, -x); then the origin is added", knownPointShared: KNOWN_SHARED, bExtents: expectedB },
  runs: [], screenshots: [], failures: [], browserErrors: [] };
const DEG = String.fromCharCode(0xb0), DOT = String.fromCharCode(0xb7);
const FEDERATED = 'canvas[aria-label="Federated model view: both models in the shared coordinate frame"]';
const fmt = (v) => { const t = v.toFixed(3); return `${t === "-0.000" ? "0.000" : t} m`; };
const close = (a, b, tol) => a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) <= tol);
const flat = (s) => String(s).replace(/\s+/g, " ").trim();

async function openFederation(page) {
  const federation = page.getByTestId("model-federation-controls");
  await federation.scrollIntoViewIfNeeded();
  if (!(await federation.locator("details").evaluate((el) => el.open))) await federation.locator("summary").first().click();
  await page.getByTestId("federation-align").waitFor({ state: "visible" });
  return federation;
}
async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(String(text));
  assert.equal(await locator.inputValue(), String(text));
}
async function canvasPixels(page) {
  return page.evaluate((sel) => {
    const c = document.querySelector(sel); if (!c) return null;
    const o = document.createElement("canvas"); o.width = c.width; o.height = c.height;
    const x = o.getContext("2d"); x.drawImage(c, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let amber = 0, teal = 0, marker = 0;
    const isAmber = (r, g, b) => r > g + 25 && g > b + 15, isTeal = (r, g, b) => g > r + 25 && b > r + 15, isMarker = (r, g, b) => r > 150 && r > g + 90 && b > g + 40;
    for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; if (isAmber(r, g, b)) amber++; else if (isTeal(r, g, b)) teal++; else if (isMarker(r, g, b)) marker++; }
    const probe = c.dataset.federatedProbe ? JSON.parse(c.dataset.federatedProbe) : null;
    let atMarker = null, amberRound = 0;
    if (probe) {
      const [px, py] = probe.pixel, at = (px + py * c.width) * 4;
      atMarker = px >= 0 && py >= 0 && px < c.width && py < c.height ? [d[at], d[at + 1], d[at + 2]] : null;
      for (let y = Math.max(0, py - 40); y <= Math.min(c.height - 1, py + 40); y++) for (let xx = Math.max(0, px - 40); xx <= Math.min(c.width - 1, px + 40); xx++) {
        const r2 = (xx - px) ** 2 + (y - py) ** 2; if (r2 < 16 * 16 || r2 > 40 * 40) continue;
        const k = (xx + y * c.width) * 4; if (isAmber(d[k], d[k + 1], d[k + 2])) amberRound++;
      }
    }
    return { amber, teal, marker, probe, atMarker, atMarkerIsMarker: atMarker ? isMarker(...atMarker) : false, amberRound };
  }, FEDERATED);
}
async function placeKnownPoint(page) {
  const check = page.getByTestId("federation-point-check");
  await check.scrollIntoViewIfNeeded();
  await page.getByTestId("federation-point-model").selectOption("B");
  for (const [index, axis] of ["X", "Y", "Z"].entries()) await typeInto(page, check.getByLabel(`Point ${axis} (m)`, { exact: true }), KNOWN_LOCAL[index]);
  await page.getByTestId("federation-point-place").click();
  await page.getByTestId("federated-probe-text").waitFor({ state: "visible" });
  await page.waitForFunction((sel) => !!document.querySelector(sel)?.dataset.federatedProbe, FEDERATED);
  await page.waitForTimeout(400);
}
async function checkKnownPoint(page, label) {
  const pointText = page.getByTestId("federation-point-text");
  const text = flat(await pointText.innerText()), shared = JSON.parse(await pointText.getAttribute("data-federation-point-shared"));
  const probeText = flat(await page.getByTestId("federated-probe-text").innerText()), pixels = await canvasPixels(page);
  assert.equal(text, `B point ${KNOWN_LOCAL.map(fmt).join(", ")} in its own coordinates lands at ${KNOWN_SHARED.map(fmt).join(", ")} in the shared frame.`, `${label}: the stated landing point is the hand calculation`);
  assert.ok(close(shared, KNOWN_SHARED, 1e-6), `${label}: ${JSON.stringify(shared)} is the hand calculation ${JSON.stringify(KNOWN_SHARED)}`);
  assert.ok(pixels.probe.distance < 1e-4 && close(pixels.probe.nearestVertex, KNOWN_SHARED, 1e-4), `${label}: B's drawn corner is at the hand-calculated point (${JSON.stringify(pixels.probe.nearestVertex)}, ${pixels.probe.distance} m away)`);
  assert.match(probeText, /^The nearest drawn vertex of B is 0\.000 m from the checked point: the point is drawn on the model where its stated placement puts it\.$/);
  assert.ok(pixels.atMarkerIsMarker, `${label}: the marker colour is on the canvas at its pixel`);
  assert.ok(pixels.amberRound > 20, `${label}: B (amber) is drawn round the marker (${pixels.amberRound} amber pixels)`);
  return { label, text, shared, probeText, probe: pixels.probe, amberRound: pixels.amberRound };
}
const parseExtents = (text, which) => {
  const match = text.match(new RegExp(`${which} extents (-?[\\d.]+) m, (-?[\\d.]+) m, (-?[\\d.]+) m to (-?[\\d.]+) m, (-?[\\d.]+) m, (-?[\\d.]+) m`));
  assert.ok(match, `${which} extents are stated: ${text}`);
  const values = match.slice(1).map(Number);
  return { min: values.slice(0, 3), max: values.slice(3) };
};
const supply = async (page, buffer, name = FILE) => { await page.getByTestId("federation-glb-file").setInputFiles({ name, mimeType: "model/gltf-binary", buffer }); await page.waitForTimeout(900); };

async function runOne(browser, vp, tag) {
  const errors = [], run = { name: vp.name + (tag ? ` (${tag})` : ""), checks: [] };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const shot = async (file, label) => {
    const dir = (red ? "runs-red/" : "runs/") + vp.name;
    mkdirSync(join(packageDir, dir), { recursive: true });
    const relative = `${dir}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  const check = (id, detail) => run.checks.push({ id, pass: true, ...(detail === undefined ? {} : { detail }) });
  try {
    run.showDesign = await openDesignWithButton(page);
    await openFederation(page);
    await supply(page, hall);
    const status = flat(await page.locator('[role="status"]').filter({ hasText: FILE }).first().innerText());
    assert.match(status, new RegExp(`^${FILE} read: ${HALL.vertices} vertices in metres\\. Its units are metres, from the GLB format\\.$`));
    assert.equal(await page.getByTestId("federation-model-b").inputValue(), "glb:" + FILE, "the chosen file is model B");
    assert.match(await page.getByTestId("federation-model-b").locator("option:checked").innerText(), new RegExp(`^GLB file: ${FILE}$`));
    const modelA = page.locator('fieldset[aria-label$="current model federation metadata"]'), modelB = page.locator('fieldset[aria-label$="loaded model federation metadata"]');
    await page.waitForFunction(() => { const e = document.querySelectorAll("[data-federation-identity]"); return e.length === 2 && [...e].every((n) => /^[a-f0-9]{64}$/.test(n.getAttribute("data-federation-identity"))); }, null, { timeout: 60000 });
    const identities = await page.locator("[data-federation-identity]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-federation-identity")));
    run.identities = identities;
    assert.equal(identities[1], hallSha, "model B's identity is the SHA-256 of the GLB file's bytes");
    assert.match(flat(await modelB.innerText()), /units: m, from the model file/);
    check("file-read-identity-units", { status, identities });

    await page.getByTestId("federation-align").click();
    await page.getByTestId("federation-summary").waitFor({ state: "visible" });
    const ownA = parseExtents(await page.getByTestId("federation-extents-text").innerText(), "A");
    await typeInto(page, modelA.getByLabel("Version", { exact: true }), "Design rev A");
    await typeInto(page, modelA.getByLabel("Discipline", { exact: true }), "Architecture");
    await typeInto(page, modelB.getByLabel("Version", { exact: true }), "Hall issue 1");
    await typeInto(page, modelB.getByLabel("Discipline", { exact: true }), "Structure");
    for (const [index, axis] of ["X", "Y", "Z"].entries()) {
      if (A_ORIGIN[index]) await typeInto(page, modelA.getByLabel(`Origin ${axis} (m)`, { exact: true }), A_ORIGIN[index]);
      if (B_ORIGIN[index]) await typeInto(page, modelB.getByLabel(`Origin ${axis} (m)`, { exact: true }), B_ORIGIN[index]);
    }
    await typeInto(page, modelB.getByLabel(`Rotation Y (${DEG})`, { exact: true }), B_ROTATION_Y);
    await page.getByTestId("federation-align").click();
    await page.waitForFunction(() => /Design rev A/.test(document.querySelector('[data-testid="federation-summary"]')?.textContent ?? ""));
    const extentsText = await page.getByTestId("federation-extents-text").innerText();
    const a = parseExtents(extentsText, "A"), b = parseExtents(extentsText, "B");
    run.extents = { ownA, a, b };
    assert.ok(close(a.min, ownA.min.map((v, i) => v + A_ORIGIN[i]), 1.5e-3) && close(a.max, ownA.max.map((v, i) => v + A_ORIGIN[i]), 1.5e-3), `A's extents moved by exactly its origin: ${JSON.stringify(a)}`);
    assert.ok(close(b.min, expectedB.min, 1.5e-3) && close(b.max, expectedB.max, 1.5e-3), `B's extents are the hand transform of the file's bounds ${JSON.stringify(expectedB)}: ${JSON.stringify(b)}`);
    const shared = [0, 1, 2].map((axis) => Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]));
    const expectedRelation = shared.every((v) => v >= 0) ? `The extents overlap by ${shared.map((v) => fmt(Math.max(0, v))).join(" x ")}.` : `The extents do not overlap: the gap is ${shared.map((v) => fmt(Math.max(0, -v))).join(", ")} along X, Y, Z.`;
    assert.ok(flat(extentsText).includes(expectedRelation), `the stated overlap or gap is the one between the hand-calculated boxes: ${expectedRelation}`);
    run.relation = expectedRelation;
    check("extents-hand-transform", { a, b, relation: expectedRelation });

    await placeKnownPoint(page);
    const fed = page.locator(FEDERATED).first();
    await fed.scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
    await shot("01-glb-aligned-known-point.png", "The design (teal) at origin (-6, 0, 4) and a supplied GLB (amber) at (30, 0.5, -8) turned 90 degrees about Y; the hall's far top corner checked and marked");
    const first = await canvasPixels(page);
    assert.ok(first.amber > 150 && first.teal > 300 && first.marker > 10, `both colours and the marker are on the canvas (amber ${first.amber}, teal ${first.teal}, marker ${first.marker})`);
    run.knownPoint = await checkKnownPoint(page, "first");
    await dragOn(page, FEDERATED, 120, 0); await page.waitForTimeout(500);
    const turned = await canvasPixels(page);
    assert.notDeepEqual(turned.probe.pixel, first.probe.pixel, "the marker moves with the view");
    assert.ok(turned.atMarkerIsMarker && turned.amberRound > 20, "after a pointer drag the marker is still drawn on the supplied model");
    await page.getByRole("button", { name: "Fit both models", exact: true }).click(); await page.waitForTimeout(600);
    check("known-point-on-drawn-vertex");

    // 2. Save, reload.
    await page.getByTestId("federation-save").click();
    await page.getByTestId("federation-saved").waitFor({ state: "visible" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await page.waitForTimeout(2000);
    await showDesignWithButton(page);
    await openFederation(page);
    const saved = page.getByTestId("federation-saved");
    await saved.waitFor({ state: "visible" });
    await page.waitForFunction(() => document.querySelector('[data-federation-saved-member="A"]')?.getAttribute("data-federation-state") === "matches", null, { timeout: 60000 });
    assert.equal(await saved.locator('[data-federation-saved-member="B"]').getAttribute("data-federation-state"), "different-model", "the file is not kept: model B is not the model loaded in its place");
    const savedBefore = flat(await saved.innerText());
    assert.ok(savedBefore.includes(`B ${DOT} federation-hall ${DOT} version Hall issue 1 ${DOT} Structure ${DOT} origin ${B_ORIGIN.map(fmt).join(", ")} ${DOT} rotation 0${DEG}, 90${DEG}, 0${DEG} ${DOT} revision ${hallSha.slice(0, 12)} ${DOT} is not the model loaded in its place now`), `B is saved with its identity and says it is not loaded: ${savedBefore}`);
    await saved.scrollIntoViewIfNeeded();
    await shot("02-saved-alignment-file-not-loaded.png", "After a reload: the saved alignment lists the file model B with its version, origin and identity and says it is not the model loaded now");
    await saved.getByRole("button", { name: "Use saved alignment", exact: true }).click();
    const askText = flat(await page.locator('[role="status"]').filter({ hasText: "choose that GLB file again" }).first().innerText());
    assert.match(askText, new RegExp(`^Model B was the file federation-hall: choose that GLB file again\\.`));
    await supply(page, hall);
    await page.waitForFunction(() => document.querySelector('[data-federation-saved-member="B"]')?.getAttribute("data-federation-state") === "matches", null, { timeout: 60000 });
    const fields = { version: await modelB.getByLabel("Version", { exact: true }).inputValue(), discipline: await modelB.getByLabel("Discipline", { exact: true }).inputValue(), origin: [], rotation: [] };
    for (const axis of ["X", "Y", "Z"]) { fields.origin.push(Number(await modelB.getByLabel(`Origin ${axis} (m)`, { exact: true }).inputValue())); fields.rotation.push(Number(await modelB.getByLabel(`Rotation ${axis} (${DEG})`, { exact: true }).inputValue())); }
    run.fieldsAfterSupply = fields;
    assert.deepEqual(fields, { version: "Hall issue 1", discipline: "Structure", origin: B_ORIGIN, rotation: [0, B_ROTATION_Y, 0] }, "choosing the file again brings back B's saved version, discipline, origin and rotation");
    assert.match(flat(await saved.innerText()), /This saved alignment still describes both loaded models\./);
    assert.equal(await saved.getAttribute("data-federation-current"), "true");
    await page.getByTestId("federation-align").click();
    await page.getByTestId("federation-summary").waitFor({ state: "visible" });
    await placeKnownPoint(page);
    await page.locator(FEDERATED).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
    run.knownPointAfterReload = await checkKnownPoint(page, "after reload and choosing the file again");
    await shot("03-file-chosen-again-same-point.png", "After a reload and choosing the same file again: the saved alignment matches both models and the same corner lands in the same place");
    await saved.scrollIntoViewIfNeeded();
    await shot("03b-saved-alignment-matches.png", "The saved alignment lists both models and reads that it still describes both loaded models");
    check("saved-alignment-and-file-chosen-again");

    // 3. A changed file of the same name.
    await supply(page, hallChanged);
    await page.waitForFunction(() => document.querySelector('[data-federation-saved-member="B"]')?.getAttribute("data-federation-state") === "model-changed", null, { timeout: 60000 });
    const changedText = flat(await saved.innerText());
    assert.match(changedText, new RegExp(`has changed since this alignment was saved \\(saved revision ${hallSha.slice(0, 12)}, now ${changedSha.slice(0, 12)}\\)`));
    assert.match(changedText, /Out of date: align again and save, or load the models it was saved with\./);
    assert.equal(await saved.getAttribute("data-federation-current"), "false");
    await saved.scrollIntoViewIfNeeded();
    await shot("04-changed-file-out-of-date.png", "The same file name with the hall one millimetre longer: the saved alignment says model B has changed since it was saved, with both revisions");
    check("changed-file-reported");

    // 4. Refusals.
    const before = await page.getByTestId("federation-model-b").inputValue();
    await supply(page, Buffer.from("ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n".repeat(2)), "hall.ifc");
    const ifcAlert = flat(await page.locator('[role="alert"]').filter({ hasText: "GLB" }).first().innerText());
    assert.match(ifcAlert, /^This is not a GLB file \(glTF binary\)\. An IFC or another format cannot be read here\.$/);
    await supply(page, hallExternal, "hall-external.glb");
    const extAlert = flat(await page.locator('[role="alert"]').filter({ hasText: "separate file" }).first().innerText());
    assert.match(extAlert, /^This GLB refers to a separate file, or to embedded text data, for its geometry\./);
    assert.equal(await page.getByTestId("federation-model-b").inputValue(), before, "a refused file leaves the model already chosen");
    await page.locator('[role="alert"]').first().scrollIntoViewIfNeeded();
    await shot("05-refused-file.png", "A GLB that refers to a separate file is refused in words; the model already chosen stays");
    run.refusals = { ifcAlert, extAlert };
    check("refusals");
    run.checks.push({ id: "all", pass: true });
  } catch (error) {
    evidence.failures.push({ viewport: vp.name, tag: tag ?? "", error: String(error?.message ?? error).split("\n").slice(0, 4).join(" ") });
    if (!red) console.error(error);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    await context.close();
  }
}

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  if (text.split(b.from).length - 1 !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}`);
  try { writeFileSync(file, text.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}

const browser = await chromium.launch({ headless: true });
try {
  if (!red) for (const vp of runViewports) await runOne(browser, vp);
  else for (const b of BREAKS) await withBreak(b, async () => { for (const vp of runViewports) await runOne(browser, vp, b.what); });
} finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.result = red ? (BREAKS.every((b) => runViewports.every((vp) => evidence.failures.some((f) => f.viewport === vp.name && f.tag === b.what))) ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
evidence.breaks = red ? BREAKS.map((b) => b.what) : undefined;
writeFileSync(join(import.meta.dirname, red ? "r12-glb.red.json" : "r12-glb.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures.map((f) => `${f.viewport} ${f.tag}: ${f.error.slice(0, 160)}`), browserErrors: evidence.browserErrors.slice(0, 5) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exitCode = 1;
