// R-12 browser journey (w-services, 2026-10-29, extended 2026-10-30): "Different origins, versions and disciplines align explicitly".
// Headless Playwright Chromium, desktop 1280x800 and tablet 834x1112, real clicks, key presses (typing, Shift+arrow, Home) and pointer drags.
// Model A is the demonstration design (synthetic), shown in Visualise > 3D viewer with the "Show my design" button. Model B is the bundled
// Caroline reconstruction (public/models/caroline, CC BY-SA 4.0).
// 1. Federate model extents, Model B = Caroline. With both origins 0, Calculate alignment and read A's own extents. Then A: version
//    "Design rev A", Architecture, origin (-6, 0, 4) m. B: version "Caroline issue 1", Structure, origin (30, 0.5, -8) m, Rotation Y 90 (a plan
//    turn). Calculate alignment.
//    - Each model shows its identity (the SHA-256 of the scene it draws); B's equals the SHA-256 of public/models/caroline/source-building.json.
//    - A's stated extents are its own extents moved by exactly (-6, 0, 4); B's equal the hand transform of the model file's bounds (a 90 degree
//      turn about Y sends (x, y, z) to (z, y, -x), then + (30, 0.5, -8)); the stated gap is the gap between those hand-calculated boxes.
//    - Known point: the corner of Caroline's main ground slab, vertex 1 of object "ground-main" in the model file, (7.3152, -0.254, 0) in B's own
//      metres, is typed into Check a point. By hand it lands at (0 + 30, -0.254 + 0.5, -7.3152 - 8) = (30, 0.246, -15.3152) m. The panel states
//      that point; the 3D view marks it and its nearest drawn vertex of B is 0.000 m away; the marker's pixel on the canvas is the marker colour
//      and Caroline's amber is drawn round it.
//    - The federated view draws both meshes: every drawn vertex of each model lies inside that model's stated extents (1 mm), every Caroline
//      vertex is drawn, both colours are on the canvas. A pointer drag turns the view and the marker follows the model; Fit both models brings
//      back the first picture; Shift+Left turns it by keys; Home brings the first picture back again.
// 2. Save alignment; reload; Show my design; the saved alignment is listed; "Use saved alignment" loads Caroline and puts back both models'
//    versions, disciplines, origins and rotation; both identities are the ones aligned; both read "matches the model loaded now". Calculate
//    alignment and the same known point lands in the same place, 0.000 m from the drawn corner.
// 3. In Design, Wall 2's height is typed from 2700 to 3000 mm; shown in 3D again, the saved alignment says model A "has changed since this
//    alignment was saved" and is out of date; B still matches.
// --expect-red: the run passes only if every viewport fails (used with a deliberate break).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { openDesignWithButton, showDesignWithButton } from "../../2026-10-25-r08-record-restore/browser/button-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8131/";
const red = process.argv.includes("--expect-red");
const redName = (process.argv.find((value) => value.startsWith("--red-name=")) ?? "--red-name=red").slice("--red-name=".length);
const runsName = red ? `runs-${redName}` : "runs";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const CAROLINE = "public/models/caroline/source-building.json";
const carolineBytes = readFileSync(join(repoRoot, CAROLINE)), caroline = JSON.parse(carolineBytes.toString("utf8"));
const carolineSha = sha(carolineBytes);
const A_ORIGIN = [-6, 0, 4], B_ORIGIN = [30, 0.5, -8], B_ROTATION_Y = 90;
// The known point: vertex 1 of Caroline's object "ground-main" (the main ground slab), read from the model file.
const slab = caroline.objects.find((object) => object.id === "ground-main");
const KNOWN_LOCAL = slab.positions.slice(3, 6);
// By hand: a 90 degree turn about Y sends (x, y, z) to (z, y, -x); then B's origin is added.
const turnY90 = ([x, y, z]) => [z, y, -x];
const place = (point) => turnY90(point).map((value, axis) => value + B_ORIGIN[axis]);
const KNOWN_SHARED = place(KNOWN_LOCAL);
const [mn, mx] = [caroline.bounds.min, caroline.bounds.max];
const expectedB = { min: [B_ORIGIN[0] + mn[2], B_ORIGIN[1] + mn[1], B_ORIGIN[2] - mx[0]], max: [B_ORIGIN[0] + mx[2], B_ORIGIN[1] + mx[1], B_ORIGIN[2] - mn[0]] };
const evidence = { schema: "xray.r12.federated-models/v2", baseUrl, mode: red ? `expected-red:${redName}` : "green", startedAt: new Date().toISOString(),
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]), srcDiff: red ? git(["diff", "--", "src"]) : "" },
  fixtures: { modelB: { path: CAROLINE, sha256: carolineSha, bounds: caroline.bounds, knownPoint: { object: "ground-main", vertex: 1, local: KNOWN_LOCAL } } },
  handCalculation: { aOrigin: A_ORIGIN, bOrigin: B_ORIGIN, bRotationDeg: [0, B_ROTATION_Y, 0], rule: "Rotation Y 90 sends (x, y, z) to (z, y, -x); then the origin is added", knownPointShared: KNOWN_SHARED, bExtents: expectedB },
  input: "Playwright bundled Chromium headless, fresh context per viewport; real clicks, key presses (typing into fields, Shift+ArrowLeft and Home on the 3D view), select choices and pointer drags; the design is shown with the Show my design button",
  runs: [], screenshots: [], failures: [], browserErrors: [] };
const DEG = String.fromCharCode(0xb0), DOT = String.fromCharCode(0xb7);
const FEDERATED = 'canvas[aria-label="Federated model view: both models in the shared coordinate frame"]';
const fmt = (v) => { const t = v.toFixed(3); return `${t === "-0.000" ? "0.000" : t} m`; };
const close = (a, b, tol) => a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) <= tol);

async function openFederation(page) {
  const federation = page.getByTestId("model-federation-controls");
  await federation.scrollIntoViewIfNeeded();
  if (!(await federation.locator("details").evaluate((el) => el.open))) await federation.locator("summary").first().click();
  await page.getByTestId("federation-align").waitFor({ state: "visible" });
  return federation;
}

/** Click into a field and replace its value by typing (real key presses). */
async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded();
  await locator.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type(String(text));
  assert.equal(await locator.inputValue(), String(text));
}

/** Pixels of the federated canvas classed by hue: amber (B), teal (A) and the checked-point marker, plus the marker's own pixel. */
async function canvasPixels(page) {
  return page.evaluate((sel) => {
    const c = document.querySelector(sel); if (!c) return null;
    const o = document.createElement("canvas"); o.width = c.width; o.height = c.height;
    const x = o.getContext("2d"); x.drawImage(c, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let amber = 0, teal = 0, marker = 0, hash = 0;
    const isAmber = (r, g, b) => r > g + 25 && g > b + 15, isTeal = (r, g, b) => g > r + 25 && b > r + 15, isMarker = (r, g, b) => r > 150 && r > g + 90 && b > g + 40;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (isAmber(r, g, b)) amber++; else if (isTeal(r, g, b)) teal++; else if (isMarker(r, g, b)) marker++;
      if ((i / 4) % 97 === 0) hash = (hash * 31 + r + g * 3 + b * 7) % 1000000007;
    }
    const probe = c.dataset.federatedProbe ? JSON.parse(c.dataset.federatedProbe) : null;
    let atMarker = null, amberRound = 0;
    if (probe) {
      const [px, py] = probe.pixel, at = (px + py * c.width) * 4;
      atMarker = px >= 0 && py >= 0 && px < c.width && py < c.height ? [d[at], d[at + 1], d[at + 2]] : null;
      // Caroline's amber in a ring 16 to 40 px round the marker (outside the marker itself).
      for (let y = Math.max(0, py - 40); y <= Math.min(c.height - 1, py + 40); y++) for (let xx = Math.max(0, px - 40); xx <= Math.min(c.width - 1, px + 40); xx++) {
        const r2 = (xx - px) ** 2 + (y - py) ** 2; if (r2 < 16 * 16 || r2 > 40 * 40) continue;
        const k = (xx + y * c.width) * 4; if (isAmber(d[k], d[k + 1], d[k + 2])) amberRound++;
      }
    }
    return { amber, teal, marker, hash, width: c.width, height: c.height, probe, atMarker, atMarkerIsMarker: atMarker ? isMarker(...atMarker) : false, amberRound };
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

/** The stated landing point and the view's measure of it against the hand calculation. Returns what was read. */
async function checkKnownPoint(page, label) {
  const pointText = page.getByTestId("federation-point-text");
  const text = (await pointText.innerText()).replace(/\s+/g, " ");
  const shared = JSON.parse(await pointText.getAttribute("data-federation-point-shared"));
  const probeText = (await page.getByTestId("federated-probe-text").innerText()).replace(/\s+/g, " ");
  const pixels = await canvasPixels(page);
  const read = { label, text, shared, probeText, probe: pixels.probe, atMarker: pixels.atMarker, atMarkerIsMarker: pixels.atMarkerIsMarker, amberRound: pixels.amberRound };
  const expectedText = `B point ${KNOWN_LOCAL.map(fmt).join(", ")} in its own coordinates lands at ${KNOWN_SHARED.map(fmt).join(", ")} in the shared frame.`;
  assert.equal(text, expectedText, `${label}: the stated landing point is the hand calculation`);
  assert.ok(close(shared, KNOWN_SHARED, 1e-9), `${label}: the stated landing point ${JSON.stringify(shared)} is the hand calculation ${JSON.stringify(KNOWN_SHARED)}`);
  assert.ok(close(pixels.probe.point, KNOWN_SHARED, 1e-9), `${label}: the marker is at the hand-calculated point`);
  assert.ok(pixels.probe.distance < 1e-4 && close(pixels.probe.nearestVertex, KNOWN_SHARED, 1e-4), `${label}: B's drawn slab corner is at the hand-calculated point (nearest drawn vertex ${JSON.stringify(pixels.probe.nearestVertex)}, ${pixels.probe.distance} m away)`);
  assert.match(probeText, /^The nearest drawn vertex of B is 0\.000 m from the checked point: the point is drawn on the model where its stated placement puts it\.$/);
  assert.ok(pixels.atMarkerIsMarker, `${label}: the marker colour is on the canvas at the marker's pixel ${JSON.stringify(pixels.probe.pixel)} (read ${JSON.stringify(pixels.atMarker)})`);
  assert.ok(pixels.amberRound > 40, `${label}: Caroline (amber) is drawn round the marker (${pixels.amberRound} amber pixels 16 to 40 px from it)`);
  return read;
}

const within = (bounds, stated, tol = 0.001) => [0, 1, 2].every((axis) => bounds.min[axis] >= stated.min[axis] - tol && bounds.max[axis] <= stated.max[axis] + tol);
const parseExtents = (text, which) => {
  const match = text.match(new RegExp(`${which} extents (-?[\\d.]+) m, (-?[\\d.]+) m, (-?[\\d.]+) m to (-?[\\d.]+) m, (-?[\\d.]+) m, (-?[\\d.]+) m`));
  assert.ok(match, `${which} extents are stated: ${text}`);
  const values = match.slice(1).map(Number);
  return { min: values.slice(0, 3), max: values.slice(3) };
};

async function runOne(browser, vp) {
  const errors = [];
  const run = { name: vp.name, checks: [] };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const shot = async (file, label) => {
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const relative = `${runsName}/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  const check = (id, detail) => run.checks.push({ id, pass: true, ...(detail === undefined ? {} : { detail }) });
  try {
    // 1. The design (A) with Caroline (B).
    run.showDesign = await openDesignWithButton(page);
    await openFederation(page);
    await page.getByTestId("federation-model-b").selectOption("caroline");
    const modelA = page.locator('fieldset[aria-label$="current model federation metadata"]');
    const modelB = page.locator('fieldset[aria-label$="loaded model federation metadata"]');
    // DERIVED COPY (wk-b12, 2026-11-06): the only change to r12-federation.mjs is this wait. The original waits until both identities are 64 hex characters, which is already true for the model that was
    // loaded before Caroline is chosen, so it can read the identities before Caroline has loaded (the race that failed 14 of 14 runs of the unchanged file at tablet). This waits for B's identity to BE Caroline's.
    await page.waitForFunction((want) => { const e = [...document.querySelectorAll("[data-federation-identity]")].map((n) => n.getAttribute("data-federation-identity")); return e.length === 2 && /^[a-f0-9]{64}$/.test(e[0] ?? "") && e[1] === want; }, carolineSha, { timeout: 60000 });
    const identities = await page.locator("[data-federation-identity]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-federation-identity")));
    run.identities = identities;
    assert.equal(identities[1], carolineSha, "model B's identity is the SHA-256 of the Caroline scene file");
    assert.notEqual(identities[0], identities[1]);
    check("identities", identities);

    // A's own extents: both origins 0, no rotation.
    await page.getByTestId("federation-align").click();
    await page.getByTestId("federation-summary").waitFor({ state: "visible" });
    const ownA = parseExtents(await page.getByTestId("federation-extents-text").innerText(), "A");
    run.ownA = ownA;

    // Versions, disciplines, origins and B's plan turn, typed.
    await typeInto(page, modelA.getByLabel("Version", { exact: true }), "Design rev A");
    await typeInto(page, modelA.getByLabel("Discipline", { exact: true }), "Architecture");
    await typeInto(page, modelB.getByLabel("Version", { exact: true }), "Caroline issue 1");
    await typeInto(page, modelB.getByLabel("Discipline", { exact: true }), "Structure");
    for (const [index, axis] of ["X", "Y", "Z"].entries()) {
      if (A_ORIGIN[index]) await typeInto(page, modelA.getByLabel(`Origin ${axis} (m)`, { exact: true }), A_ORIGIN[index]);
      if (B_ORIGIN[index]) await typeInto(page, modelB.getByLabel(`Origin ${axis} (m)`, { exact: true }), B_ORIGIN[index]);
    }
    await typeInto(page, modelB.getByLabel(`Rotation Y (${DEG})`, { exact: true }), B_ROTATION_Y);
    await page.getByTestId("federation-align").click();
    const summary = page.getByTestId("federation-summary");
    await page.waitForFunction(() => /Design rev A/.test(document.querySelector('[data-testid="federation-summary"]')?.textContent ?? ""));
    const summaryText = (await summary.innerText()).replace(/\s+/g, " ");
    run.summary = summaryText.slice(0, 1000);
    const extentsText = await page.getByTestId("federation-extents-text").innerText();
    run.extentsText = extentsText;

    // The known point, then the first picture (taken before the drawn checks, so a red run shows what went wrong).
    await placeKnownPoint(page);
    const fedCanvas = page.locator(FEDERATED).first();
    await fedCanvas.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await shot("01-aligned-known-point.png", "Design (teal) at origin (-6, 0, 4) and Caroline (amber) at (30, 0.5, -8) turned 90 degrees about Y; the slab corner checked point marked");
    const first = await canvasPixels(page);
    // The stated numbers, scrolled into view (the desktop panel is a narrow column).
    await page.getByTestId("federation-summary").evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(300);
    await shot("01a-stated-versions-origins-extents.png", "The stated versions, disciplines, revisions, origins, rotation, extents and gap");
    await page.getByTestId("federation-point-text").evaluate((el) => el.scrollIntoView({ block: "end" }));
    await page.waitForTimeout(300);
    await shot("01b-stated-known-point.png", "Check a point: the slab corner typed in B's own metres and where it lands in the shared frame");
    run.pixels = { amber: first.amber, teal: first.teal, marker: first.marker, hash: first.hash, width: first.width, height: first.height };

    assert.match(summaryText, new RegExp(`A ${DOT} .* ${DOT} version Design rev A ${DOT} Architecture ${DOT} revision ${identities[0].slice(0, 12)}`));
    assert.ok(summaryText.includes(`version Caroline issue 1 ${DOT} Structure ${DOT} revision ${carolineSha.slice(0, 12)}`), "B's version, discipline and revision are shown");
    assert.ok(summaryText.includes(`Origin ${A_ORIGIN.map(fmt).join(", ")} ${DOT} rotation 0.00${DEG}, 0.00${DEG}, 0.00${DEG}`), "A's stated origin");
    assert.ok(summaryText.includes(`Origin ${B_ORIGIN.map(fmt).join(", ")} ${DOT} rotation 0.00${DEG}, 90.00${DEG}, 0.00${DEG}`), "B's stated origin and rotation");
    assert.ok(summaryText.includes(`origin delta ${B_ORIGIN.map((v, i) => fmt(v - A_ORIGIN[i])).join(", ")}`), "the B-A origin delta is (36, 0.5, -12)");
    check("versions-disciplines-origins-stated");
    const statedA = parseExtents(extentsText, "A"), statedB = parseExtents(extentsText, "B");
    const expectedA = { min: ownA.min.map((v, i) => v + A_ORIGIN[i]), max: ownA.max.map((v, i) => v + A_ORIGIN[i]) };
    assert.ok(close(statedA.min, expectedA.min, 0.0011) && close(statedA.max, expectedA.max, 0.0011), `A's stated extents are its own moved by (-6, 0, 4): ${JSON.stringify(statedA)} vs ${JSON.stringify(expectedA)}`);
    const expectedBText = `B extents ${expectedB.min.map(fmt).join(", ")} to ${expectedB.max.map(fmt).join(", ")}`;
    assert.ok(extentsText.includes(expectedBText), `B's stated extents are the hand transform: expected "${expectedBText}" in "${extentsText}"`);
    const gap = [0, 1, 2].map((axis) => Math.max(0, Math.max(expectedA.min[axis], expectedB.min[axis]) - Math.min(expectedA.max[axis], expectedB.max[axis])));
    const gapMatch = extentsText.match(/the gap is (-?[\d.]+) m, (-?[\d.]+) m, (-?[\d.]+) m along X, Y, Z/);
    assert.ok(gapMatch && close(gapMatch.slice(1).map(Number), gap, 0.0021), `the stated gap is the gap between the hand-calculated boxes ${JSON.stringify(gap)}: ${extentsText}`);
    run.handGap = gap;
    check("extents-and-gap-equal-hand-calculation", { statedA, statedB, gap });
    run.knownPoint = await checkKnownPoint(page, "first alignment");
    check("known-point-lands-where-hand-calculation-says", run.knownPoint);

    // The drawn meshes against the stated extents.
    const drawn = JSON.parse(await fedCanvas.getAttribute("data-federated-drawn"));
    run.drawn = drawn;
    assert.equal(Object.keys(drawn).length, 2, "both models are drawn");
    assert.ok(within(JSON.parse(drawn.caroline.bounds), expectedB), `every drawn Caroline vertex lies inside B's stated extents: ${drawn.caroline.bounds}`);
    assert.ok(within(JSON.parse(drawn.designed.bounds), statedA), `every drawn design vertex lies inside A's stated extents: ${drawn.designed.bounds}`);
    assert.equal(drawn.caroline.vertices, caroline.objects.reduce((n, o) => n + o.positions.length / 3, 0), "every Caroline vertex is drawn");
    assert.ok(first.amber > 300 && first.teal > 300 && first.marker > 20, `both colours and the marker are on the canvas (amber ${first.amber}, teal ${first.teal}, marker ${first.marker})`);
    check("drawn-inside-stated-extents");

    // Pointer drag, Fit, keys.
    await dragOn(page, FEDERATED, 120, 0);
    await page.waitForTimeout(500);
    const turned = await canvasPixels(page);
    assert.notEqual(turned.hash, first.hash, "a pointer drag turns the federated view");
    assert.notDeepEqual(turned.probe.pixel, first.probe.pixel, "the marker moves with the view");
    assert.ok(turned.atMarkerIsMarker && turned.amberRound > 40, `after the drag the marker is still drawn on Caroline (amber round it ${turned.amberRound})`);
    await page.getByRole("button", { name: "Fit both models", exact: true }).click();
    await page.waitForTimeout(600);
    const refit = await canvasPixels(page);
    assert.equal(refit.hash, first.hash, "Fit both models brings back the first picture");
    await fedCanvas.focus();
    for (let i = 0; i < 3; i++) { await page.keyboard.press("Shift+ArrowLeft"); await page.waitForTimeout(150); }
    const keyed = await canvasPixels(page);
    assert.notEqual(keyed.hash, first.hash, "Shift+Left turns the federated view");
    assert.ok(keyed.atMarkerIsMarker, "after the keys the marker is still drawn at its pixel");
    await page.keyboard.press("Home");
    await page.waitForTimeout(600);
    const homed = await canvasPixels(page);
    assert.equal(homed.hash, first.hash, "Home brings back the first picture");
    run.pixelHashes = { first: first.hash, turned: turned.hash, refit: refit.hash, keyed: keyed.hash, home: homed.hash };
    run.markerPixels = { first: first.probe.pixel, turned: turned.probe.pixel, keyed: keyed.probe.pixel };
    check("pointer-and-keys");

    // 2. Save, reload, use the saved alignment.
    await page.getByTestId("federation-save").click();
    await page.getByTestId("federation-saved").waitFor({ state: "visible" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await page.waitForTimeout(2000);
    run.showDesignAfterReload = await showDesignWithButton(page);
    await openFederation(page);
    const saved = page.getByTestId("federation-saved");
    await saved.waitFor({ state: "visible" });
    await saved.getByRole("button", { name: "Use saved alignment", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="federation-saved"]')?.getAttribute("data-federation-current") === "true", null, { timeout: 60000 });
    const savedText = (await saved.innerText()).replace(/\s+/g, " ");
    run.savedAfterReload = savedText.slice(0, 800);
    assert.ok(savedText.includes(`A ${DOT} Courtyard studio / demonstration ${DOT} version Design rev A ${DOT} Architecture ${DOT} origin ${A_ORIGIN.map(fmt).join(", ")} ${DOT} rotation 0${DEG}, 0${DEG}, 0${DEG} ${DOT} revision ${identities[0].slice(0, 12)} ${DOT} matches the model loaded now`), `A is saved with its version, discipline, origin and identity and matches: ${savedText}`);
    assert.ok(savedText.includes(`version Caroline issue 1 ${DOT} Structure ${DOT} origin ${B_ORIGIN.map(fmt).join(", ")} ${DOT} rotation 0${DEG}, 90${DEG}, 0${DEG} ${DOT} revision ${carolineSha.slice(0, 12)} ${DOT} matches the model loaded now`), `B is saved with its version, discipline, origin, rotation and identity and matches: ${savedText}`);
    assert.match(savedText, /This saved alignment still describes both loaded models\./);
    const afterIdentities = await page.locator("[data-federation-identity]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-federation-identity")));
    assert.deepEqual(afterIdentities, identities, "after the reload both models have the identities they were aligned with");
    assert.equal(await page.getByTestId("federation-model-b").inputValue(), "caroline");
    const fields = {};
    for (const [name, fieldset] of [["A", modelA], ["B", modelB]]) {
      fields[name] = { version: await fieldset.getByLabel("Version", { exact: true }).inputValue(), discipline: await fieldset.getByLabel("Discipline", { exact: true }).inputValue(), origin: [], rotation: [] };
      for (const axis of ["X", "Y", "Z"]) {
        fields[name].origin.push(Number(await fieldset.getByLabel(`Origin ${axis} (m)`, { exact: true }).inputValue()));
        fields[name].rotation.push(Number(await fieldset.getByLabel(`Rotation ${axis} (${DEG})`, { exact: true }).inputValue()));
      }
    }
    run.fieldsAfterReload = fields;
    assert.deepEqual(fields, { A: { version: "Design rev A", discipline: "Architecture", origin: A_ORIGIN, rotation: [0, 0, 0] }, B: { version: "Caroline issue 1", discipline: "Structure", origin: B_ORIGIN, rotation: [0, B_ROTATION_Y, 0] } }, "the saved versions, disciplines, origins and rotations are back in the fields");
    check("identity-version-discipline-origin-kept-after-reload", { identities: afterIdentities, fields });
    await page.getByTestId("federation-align").click();
    await page.getByTestId("federation-summary").waitFor({ state: "visible" });
    await placeKnownPoint(page);
    await page.locator(FEDERATED).first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await shot("02-after-reload-known-point-again.png", "After a reload and Use saved alignment: the same known point lands in the same place on Caroline");
    run.knownPointAfterReload = await checkKnownPoint(page, "after reload");
    await page.getByTestId("federation-point-text").evaluate((el) => el.scrollIntoView({ block: "end" }));
    await page.waitForTimeout(300);
    await shot("02b-after-reload-stated-known-point.png", "After a reload: the same known point stated in the same place");
    check("known-point-same-after-reload");
    await saved.scrollIntoViewIfNeeded();
    await shot("03-saved-alignment-matches-after-reload.png", "After a reload: the saved alignment lists both models' versions, disciplines, origins and identities, and matches both");

    // 3. Change the design; the saved alignment is out of date for A.
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    const tree = page.locator("details.arch-design-tree");
    if (!(await tree.evaluate((el) => el.open))) await tree.locator("summary").click();
    await tree.getByRole("button", { name: "Wall 2", exact: true }).click();
    const heightField = page.getByLabel("Wall height mm", { exact: true });
    await heightField.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("3000");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    run.showDesignAfterChange = await showDesignWithButton(page);
    await openFederation(page);
    await page.waitForFunction(() => { const v = document.querySelector('[data-testid="federation-saved"]')?.getAttribute("data-federation-current"); return v === "true" || v === "false"; }, null, { timeout: 60000 });
    await page.getByTestId("federation-saved").getByRole("button", { name: "Use saved alignment", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-federation-saved-member="B"]')?.getAttribute("data-federation-state") === "matches", null, { timeout: 60000 });
    const stale = page.getByTestId("federation-saved");
    const staleText = (await stale.innerText()).replace(/\s+/g, " ");
    run.savedAfterChange = staleText.slice(0, 800);
    await stale.scrollIntoViewIfNeeded();
    await shot("04-design-changed-alignment-out-of-date.png", "Wall 2 raised in Design: the saved alignment says model A has changed and is out of date; B still matches");
    assert.equal(await page.locator('[data-federation-saved-member="A"]').getAttribute("data-federation-state"), "model-changed", "model A has changed since the alignment was saved");
    const savedRevision = identities[0].slice(0, 12);
    assert.match(staleText, new RegExp(`A .* Design rev A .* has changed since this alignment was saved \\(saved revision ${savedRevision}, now [a-f0-9]{12}\\)`));
    assert.ok(!staleText.includes(`now ${savedRevision}`), "the revision now is not the saved one");
    assert.match(staleText, /Out of date: align again and save, or load the models it was saved with\./);
    assert.equal(await stale.getAttribute("data-federation-current"), "false");
    check("changed-design-reported-out-of-date");
    run.checks.push({ id: "all", pass: true });
  } catch (error) {
    evidence.failures.push({ viewport: vp.name, error: String(error?.message ?? error).split("\n").slice(0, 4).join(" ") });
    if (!red) console.error(error);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    await context.close();
  }
}

const browser = await chromium.launch({ headless: true });
try { for (const vp of viewports) await runOne(browser, vp); } finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.result = red ? (evidence.failures.length === viewports.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(import.meta.dirname, red ? `r12-${redName}.json` : "r12-green.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, browserErrors: evidence.browserErrors.slice(0, 5) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exitCode = 1;
