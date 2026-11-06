// R-12 "Federated model coordination": "Different origins, versions and disciplines align explicitly." (wk-r11, 2026-11-06)
// Extends the three R-12 journeys already in the repo (proof/growth/2026-10-29-review3d-R-12, 2026-10-30-r12-backup-federation, 2026-10-30-review3d-R-12-glb) with
// what they did not do: BOTH models carry a stated origin AND a rotation about all THREE axes, a known point is checked on EACH model against an
// independent hand calculation (a 3x3 matrix product Rz.Ry.Rx plus the origin, written here, not the app's formula), a model's version is moved on
// (rev A -> rev B after a design edit) and the alignment is saved again, and the alignment is read from the stored record, after a reload, and in a
// fresh profile after a project backup.
//   Model A  the demonstration design: version "Design rev A", discipline Architecture, origin (-6, 0, 4) m, rotation (12, 35, -8) degrees.
//   Model B  the bundled Caroline reconstruction: "Caroline issue 1", Structure, origin (30, 0.5, -8) m, rotation (-20, 90, 15) degrees.
//   Known points: a corner of A's ground slab and Caroline's main ground-slab corner (vertex 1 of "ground-main").
// Phases: 1 type, align, check stated numbers / hand extents / both points stated and drawn / each drawn mesh's box against the hand placement of its vertices. 2 save and read the stored record. 3 reload, use the saved
// alignment, fields and points again. 4 raise Wall 2 in Design: the saved alignment says A changed; move A to "Design rev B", align and save again.
// 5 download a project backup, read the package, restore it in a fresh profile: the alignment, its states and both points again.
// Units: a model's units come from its file (the bundled models and a GLB are metres), they are not typed, so a different-units pair cannot be made in the UI.
// All checks are soft so an expected-red run can name exactly which checks go red.
//   node r12-explicit.mjs <base url> [--expect-red --red-name=<name> --expect-fail=<id,id,...>]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { openDesignWithButton, showDesignWithButton } from "./button-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((v) => v.startsWith("http")) ?? "http://127.0.0.1:8124/";
const red = process.argv.includes("--expect-red");
const redName = (process.argv.find((v) => v.startsWith("--red-name=")) ?? "--red-name=red").slice("--red-name=".length);
const expectFail = (process.argv.find((v) => v.startsWith("--expect-fail=")) ?? "--expect-fail=").slice("--expect-fail=".length).split(",").filter(Boolean).sort();
const runsName = red ? `runs-r12-red-${redName}` : "runs-r12";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const DEG = String.fromCharCode(0xb0), DOT = String.fromCharCode(0xb7), EM = String.fromCharCode(0x2014);
const ascii = (s) => String(s ?? "").replace(/[^\x09\x0a\x0d\x20-\x7e]/g, (c) => (c === EM ? "-" : c === DOT ? "|" : c === DEG ? "deg" : "?"));
const FEDERATED = 'canvas[aria-label="Federated model view: both models in the shared coordinate frame"]';

// ---------------------------------------------------------------- the stated alignment and the independent hand calculation
const CAROLINE = "public/models/caroline/source-building.json";
const carolineBytes = readFileSync(join(repoRoot, CAROLINE)), caroline = JSON.parse(carolineBytes.toString("utf8")), carolineSha = sha(carolineBytes);
const A = { version: "Design rev A", discipline: "Architecture", origin: [-6, 0, 4], rotation: [12, 35, -8] };
const B = { version: "Caroline issue 1", discipline: "Structure", origin: [30, 0.5, -8], rotation: [-20, 90, 15] };
const A_REV_B_VERSION = "Design rev B";
const rad = (d) => d * Math.PI / 180;
const mul = (P, Q) => P.map((row, i) => Q[0].map((_, j) => row.reduce((sum, _v, k) => sum + P[i][k] * Q[k][j], 0)));
const Rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
const Ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const Rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
/** x first, then y, then z, as the panel says: the matrix is Rz . Ry . Rx, applied to a column vector, then the origin is added. */
const place = (point, member) => { const M = mul(Rz(rad(member.rotation[2])), mul(Ry(rad(member.rotation[1])), Rx(rad(member.rotation[0])))); return [0, 1, 2].map((i) => M[i][0] * point[0] + M[i][1] * point[1] + M[i][2] * point[2] + member.origin[i]); };
const handBox = (bounds, member) => {
  const pts = []; for (const x of [bounds.min[0], bounds.max[0]]) for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]]) pts.push(place([x, y, z], member));
  return { min: [0, 1, 2].map((a) => Math.min(...pts.map((p) => p[a]))), max: [0, 1, 2].map((a) => Math.max(...pts.map((p) => p[a]))) };
};
const handRelation = (b1, b2) => { const shared = [0, 1, 2].map((a) => Math.min(b1.max[a], b2.max[a]) - Math.max(b1.min[a], b2.min[a])); return { overlaps: shared.every((v) => v >= 0), shared }; };
/** The box round every vertex of a model after the hand placement (what the 3D view's drawn mesh must fill), from a flat x, y, z array. */
const handVertexBox = (flat, member) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < flat.length; i += 3) { const q = place([flat[i], flat[i + 1], flat[i + 2]], member); for (let a = 0; a < 3; a++) { if (q[a] < min[a]) min[a] = q[a]; if (q[a] > max[a]) max[a] = q[a]; } }
  return { min, max };
};
const fmt = (v) => { const t = v.toFixed(3); return `${t === "-0.000" ? "0.000" : t} m`; };
const close = (a, b, tol) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);
const within = (bounds, stated, tol = 0.001) => [0, 1, 2].every((a) => bounds.min[a] >= stated.min[a] - tol && bounds.max[a] <= stated.max[a] + tol);
const CAROLINE_FLAT = caroline.objects.flatMap((o) => o.positions);
const KNOWN_B = caroline.objects.find((o) => o.id === "ground-main").positions.slice(3, 6);

const evidence = { schema: "xray.r12.explicit-alignment/v1", baseUrl, mode: red ? `expected-red:${redName}` : "green", expectedFailingChecks: red ? expectFail : null,
  startedAt: new Date().toISOString(), source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]), srcDiff: red ? git(["diff", "--", "src"]) : "" },
  fixtures: { modelB: { path: CAROLINE, sha256: carolineSha, bounds: caroline.bounds, knownPointLocal: KNOWN_B } },
  statedAlignment: { A, B, A_REV_B_VERSION, rule: "shared = Rz.Ry.Rx . (local metres) + origin, written in the harness as a matrix product" },
  input: "Playwright bundled Chromium headless, fresh context per viewport; real clicks and typing into every field, select choices, a download and a file chooser; the design is shown with the Show my design button",
  runs: [], screenshots: [], failures: [], browserErrors: [] };

// ---------------------------------------------------------------- the app, read only
async function designScene(page) {
  return page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { buildDesignedScene } = await import("/src/studio/architect/designedScene.ts");
    const raw = localStorage.getItem("xray:architect:v1:" + encodeURIComponent(useStudio.getState().job.id));
    const stored = JSON.parse(raw), p = stored.walls ? stored : stored.project ?? stored.value ?? null;
    const scene = buildDesignedScene(p), slab = scene.objects.find((o) => o.category === "slab");
    const verts = []; for (let i = 0; i < slab.positions.length; i += 3) verts.push([slab.positions[i], slab.positions[i + 1], slab.positions[i + 2]]);
    // the slab corner farthest from the origin, so no coordinate is zero by accident
    verts.sort((u, v) => (v[0] + v[1] + v[2]) - (u[0] + u[1] + u[2]));
    const all = []; for (const o of scene.objects) for (const v of o.positions) all.push(v);
    return { revision: p.revision, title: scene.source.title ?? scene.source.name, bounds: scene.bounds, units: scene.units, slabId: slab.id, slabCorner: verts[0], wall2: p.walls.find((w) => w.name === "Wall 2").height, positions: all };
  });
}
const storedAlignment = (page) => page.evaluate(() => { const k = Object.keys(localStorage).filter((x) => x.startsWith("xray:model-federation:v1:")); return k.length === 1 ? { key: k[0], raw: localStorage.getItem(k[0]) } : { key: null, raw: null, count: k.length }; });
async function openFederation(page) {
  const federation = page.getByTestId("model-federation-controls");
  await federation.scrollIntoViewIfNeeded();
  if (!(await federation.locator("details").evaluate((el) => el.open))) await federation.locator("summary").first().click();
  await page.getByTestId("federation-align").waitFor({ state: "visible" });
}
async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(String(text));
  if ((await locator.inputValue()) !== String(text)) throw Error(`typed "${text}" but the field holds "${await locator.inputValue()}"`);
}
const fieldsetA = (page) => page.locator('fieldset[aria-label$="current model federation metadata"]');
const fieldsetB = (page) => page.locator('fieldset[aria-label$="loaded model federation metadata"]');
async function typeMember(page, fieldset, member) {
  await typeInto(page, fieldset.getByLabel("Version", { exact: true }), member.version);
  await typeInto(page, fieldset.getByLabel("Discipline", { exact: true }), member.discipline);
  for (const [i, axis] of ["X", "Y", "Z"].entries()) {
    if (member.origin[i]) await typeInto(page, fieldset.getByLabel(`Origin ${axis} (m)`, { exact: true }), member.origin[i]);
    if (member.rotation[i]) await typeInto(page, fieldset.getByLabel(`Rotation ${axis} (${DEG})`, { exact: true }), member.rotation[i]);
  }
}
async function readFields(fieldset) {
  const out = { version: await fieldset.getByLabel("Version", { exact: true }).inputValue(), discipline: await fieldset.getByLabel("Discipline", { exact: true }).inputValue(), origin: [], rotation: [] };
  for (const axis of ["X", "Y", "Z"]) { out.origin.push(Number(await fieldset.getByLabel(`Origin ${axis} (m)`, { exact: true }).inputValue())); out.rotation.push(Number(await fieldset.getByLabel(`Rotation ${axis} (${DEG})`, { exact: true }).inputValue())); }
  return out;
}
const identities = (page) => page.locator("[data-federation-identity]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-federation-identity")));
async function waitIdentities(page, wantB) {
  await page.waitForFunction((want) => { const e = [...document.querySelectorAll("[data-federation-identity]")].map((n) => n.getAttribute("data-federation-identity")); return e.length === 2 && /^[a-f0-9]{64}$/.test(e[0]) && e[1] === want; }, wantB, { timeout: 60000 });
}
async function align(page) {
  await page.getByTestId("federation-align").click();
  await page.getByTestId("federation-summary").waitFor({ state: "visible", timeout: 20000 });
  await page.waitForFunction((sel) => !!document.querySelector(sel), FEDERATED, { timeout: 30000 });
  await page.waitForTimeout(600);
}
/** Type a known point of one model, place it, and read both what the panel states and what the 3D view drew. */
async function placePoint(page, which, local, member) {
  const box = page.getByTestId("federation-point-check");
  await box.scrollIntoViewIfNeeded();
  await page.getByTestId("federation-point-model").selectOption(which);
  for (const [i, axis] of ["X", "Y", "Z"].entries()) await typeInto(page, box.getByLabel(`Point ${axis} (m)`, { exact: true }), local[i]);
  await page.getByTestId("federation-point-place").click();
  const want = place(local, member);
  await page.waitForFunction(({ sel, want }) => { try { const p = JSON.parse(document.querySelector(sel)?.dataset.federatedProbe ?? "null"); return !!p && p.point.every((v, i) => Math.abs(v - want[i]) < 1e-6); } catch { return false; } }, { sel: FEDERATED, want }, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  const pointEl = page.getByTestId("federation-point-text");
  const text = (await pointEl.innerText()).replace(/\s+/g, " ");
  const shared = JSON.parse(await pointEl.getAttribute("data-federation-point-shared"));
  const probe = JSON.parse((await page.locator(FEDERATED).getAttribute("data-federated-probe")) ?? "null");
  const probeText = (await page.getByTestId("federated-probe-text").innerText().catch(() => "")).replace(/\s+/g, " ");
  return { which, local, want, text, shared, probe, probeText };
}
const checkStated = (read, label) => {
  const expectedText = `${read.which} point ${read.local.map(fmt).join(", ")} in its own coordinates lands at ${read.want.map(fmt).join(", ")} in the shared frame.`;
  if (read.text !== expectedText) throw Error(`${label}: the stated landing point reads "${ascii(read.text)}", the hand calculation is "${ascii(expectedText)}"`);
  if (!close(read.shared, read.want, 1e-9)) throw Error(`${label}: stated ${JSON.stringify(read.shared)} vs hand ${JSON.stringify(read.want)}`);
  return { shared: read.shared };
};
const checkDrawn = (read, label) => {
  if (!read.probe) throw Error(`${label}: the 3D view reports no checked point`);
  if (!close(read.probe.point, read.want, 1e-6)) throw Error(`${label}: the marker is at ${JSON.stringify(read.probe.point)}, not the hand-calculated ${JSON.stringify(read.want)}`);
  if (!(read.probe.distance < 1e-4) || !close(read.probe.nearestVertex, read.want, 1e-4)) throw Error(`${label}: the drawn model's nearest vertex to the hand-calculated point is ${JSON.stringify(read.probe.nearestVertex)}, ${read.probe.distance} m away`);
  if (!new RegExp(`^The nearest drawn vertex of ${read.which} is 0\\.000 m from the checked point`).test(read.probeText)) throw Error(`${label}: the 3D view says "${ascii(read.probeText).slice(0, 120)}"`);
  return { distance: read.probe.distance, nearestVertex: read.probe.nearestVertex };
};
const parseExtents = (text, which) => {
  const m = text.match(new RegExp(`${which} extents (-?[\\d.]+) m, (-?[\\d.]+) m, (-?[\\d.]+) m to (-?[\\d.]+) m, (-?[\\d.]+) m, (-?[\\d.]+) m`));
  if (!m) throw Error(`${which} extents are not stated: ${ascii(text).slice(0, 200)}`);
  const v = m.slice(1).map(Number); return { min: v.slice(0, 3), max: v.slice(3) };
};
async function openBackups(page) {
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}

async function runOne(browser, vp) {
  const errors = [], run = { name: vp.name, checks: [], notes: {} };
  evidence.runs.push(run);
  const packagePath = join(packageDir, `.tmp-${vp.name}-package.json`);
  let P1 = null, P2 = null;
  const shot = async (page, file, label) => {
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const relative = `${runsName}/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  /** The federated 3D view itself, scrolled to the middle of the window (the text captures show the panel, this shows the meshes and the marker). */
  const viewShot = async (page, file, label) => {
    await page.locator(FEDERATED).first().evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" }));
    await page.waitForTimeout(500);
    await shot(page, file, label);
  };
  const check = async (id, fn) => {
    try { const detail = await fn(); run.checks.push({ id, pass: true, detail: detail ?? null }); return true; }
    catch (error) { run.checks.push({ id, pass: false, error: ascii(String(error?.message ?? error)).slice(0, 700) }); return false; }
  };
  /** What a saved-alignment list must state for a member: version, discipline, origin, rotation, revision (12 characters), and "matches the model loaded now". */
  const memberLine = (letter, title, member, revision) => `${letter} ${DOT} ${title} ${DOT} version ${member.version} ${DOT} ${member.discipline} ${DOT} origin ${member.origin.map(fmt).join(", ")} ${DOT} rotation ${member.rotation.map((v) => `${v}${DEG}`).join(", ")} ${DOT} revision ${revision.slice(0, 12)} ${DOT} matches the model loaded now`;
  try {
    // ================= phase 1: model A (the design) and model B (Caroline), stated and checked
    P1 = await boot(browser, vp, baseUrl, errors);
    let page = P1.page;
    await openDesignWithButton(page);
    const sceneA = await designScene(page);
    run.notes.sceneA = { revision: sceneA.revision, bounds: sceneA.bounds, slabCorner: sceneA.slabCorner };
    await openFederation(page);
    await page.getByTestId("federation-model-b").selectOption("caroline");
    await waitIdentities(page, carolineSha);
    const ids1 = await identities(page);
    await typeMember(page, fieldsetA(page), A);
    await typeMember(page, fieldsetB(page), B);
    await align(page);
    const summary1 = (await page.getByTestId("federation-summary").innerText()).replace(/\s+/g, " ");
    const extentsText = await page.getByTestId("federation-extents-text").innerText();
    run.notes.summary1 = ascii(summary1).slice(0, 700);
    run.notes.extentsText1 = ascii(extentsText);
    await check("identities-b-is-the-file-hash", async () => {
      if (ids1[1] !== carolineSha) throw Error("model B's identity is not the SHA-256 of the Caroline scene file");
      if (ids1[0] === ids1[1] || !/^[a-f0-9]{64}$/.test(ids1[0])) throw Error("model A's identity is not its own 64-hex digest");
      return { A: ids1[0].slice(0, 12), B: ids1[1].slice(0, 12) };
    });
    await check("every-stated-value-is-shown", async () => {
      const lineA = `A ${DOT} ${sceneA.title} ${DOT} version ${A.version} ${DOT} ${A.discipline} ${DOT} revision ${ids1[0].slice(0, 12)}`;
      const lineB = `B ${DOT} Caroline's Farmhouse ${DOT} version ${B.version} ${DOT} ${B.discipline} ${DOT} revision ${carolineSha.slice(0, 12)}`;
      const rot = (m) => m.rotation.map((v) => `${v.toFixed(2)}${DEG}`).join(", ");
      const need = [lineA, lineB, `Origin ${A.origin.map(fmt).join(", ")} ${DOT} rotation ${rot(A)}`, `Origin ${B.origin.map(fmt).join(", ")} ${DOT} rotation ${rot(B)}`,
        `origin delta ${B.origin.map((v, i) => fmt(v - A.origin[i])).join(", ")}`, `XYZ angle component delta ${B.rotation.map((v, i) => `${(v - A.rotation[i]).toFixed(2)}${DEG}`).join(", ")}`];
      const missing = need.filter((t) => !summary1.includes(t));
      if (missing.length) throw Error(`the summary does not state: ${missing.map(ascii).join(" || ")}`);
      return { stated: need.length };
    });
    const handA = handBox(sceneA.bounds, A), handB = handBox(caroline.bounds, B);
    await check("extents-equal-the-hand-calculation", async () => {
      const a = parseExtents(extentsText, "A"), b = parseExtents(extentsText, "B");
      if (!close(a.min, handA.min, 0.0011) || !close(a.max, handA.max, 0.0011)) throw Error(`A: stated ${JSON.stringify(a)} vs hand ${JSON.stringify(handA)}`);
      if (!close(b.min, handB.min, 0.0011) || !close(b.max, handB.max, 0.0011)) throw Error(`B: stated ${JSON.stringify(b)} vs hand ${JSON.stringify(handB)}`);
      return { handA, handB };
    });
    await check("overlap-or-gap-equals-the-hand-calculation", async () => {
      const rel = handRelation(handA, handB);
      if (rel.overlaps) {
        const m = extentsText.match(/overlap by (-?[\d.]+) m x (-?[\d.]+) m x (-?[\d.]+) m/);
        if (!m || !close(m.slice(1).map(Number), rel.shared, 0.0021)) throw Error(`hand: the boxes overlap by ${JSON.stringify(rel.shared)}; the panel says "${ascii(extentsText).slice(-160)}"`);
      } else {
        const m = extentsText.match(/the gap is (-?[\d.]+) m, (-?[\d.]+) m, (-?[\d.]+) m along X, Y, Z/);
        const gap = rel.shared.map((v) => Math.max(0, -v));
        if (!m || !close(m.slice(1).map(Number), gap, 0.0021)) throw Error(`hand: gap ${JSON.stringify(gap)}; the panel says "${ascii(extentsText).slice(-160)}"`);
      }
      return rel;
    });
    const pointA = await placePoint(page, "A", sceneA.slabCorner, A);
    await shot(page, "01-a-point-checked.png", "Model A's ground-slab corner placed with A's origin and X, Y, Z rotation");
    await viewShot(page, "01v-a-point-in-the-3d-view.png", "The 3D view with both models placed and model A's slab corner marked");
    await check("point-a-stated", async () => checkStated(pointA, "A"));
    await check("point-a-drawn", async () => checkDrawn(pointA, "A"));
    const pointB = await placePoint(page, "B", KNOWN_B, B);
    await shot(page, "02-b-point-checked.png", "Model B's ground-slab corner placed with B's origin and X, Y, Z rotation");
    await viewShot(page, "02v-b-point-in-the-3d-view.png", "The 3D view with both models placed and model B's slab corner marked");
    await check("point-b-stated", async () => checkStated(pointB, "B"));
    await check("point-b-drawn", async () => checkDrawn(pointB, "B"));
    await check("drawn-meshes-match-the-hand-calculation", async () => {
      const drawn = JSON.parse(await page.locator(FEDERATED).getAttribute("data-federated-drawn"));
      const a = parseExtents(extentsText, "A"), b = parseExtents(extentsText, "B");
      if (Object.keys(drawn).length !== 2) throw Error("both models are not drawn");
      const dA = JSON.parse(drawn.designed.bounds), dB = JSON.parse(drawn.caroline.bounds);
      const hA = handVertexBox(sceneA.positions, A), hB = handVertexBox(CAROLINE_FLAT, B);
      if (!close(dA.min, hA.min, 0.001) || !close(dA.max, hA.max, 0.001)) throw Error(`the drawn design fills ${drawn.designed.bounds}; the hand calculation of its vertices gives ${JSON.stringify(hA)}`);
      if (!close(dB.min, hB.min, 0.001) || !close(dB.max, hB.max, 0.001)) throw Error(`the drawn Caroline fills ${drawn.caroline.bounds}; the hand calculation of its vertices gives ${JSON.stringify(hB)}`);
      if (!within(dA, a) || !within(dB, b)) throw Error("a drawn mesh reaches outside its stated extents");
      if (drawn.caroline.vertices !== CAROLINE_FLAT.length / 3 || drawn.designed.vertices !== sceneA.positions.length / 3) throw Error(`vertex counts drawn ${drawn.designed.vertices}/${drawn.caroline.vertices}`);
      return { designed: drawn.designed.bounds, caroline: drawn.caroline.bounds, vertices: [drawn.designed.vertices, drawn.caroline.vertices] };
    });
    await page.getByTestId("federation-summary").evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(300);
    await shot(page, "03-stated-values.png", "The stated versions, disciplines, revisions, origins, X, Y, Z rotations, extents and gap");

    // ================= phase 2: save, read the stored record
    await page.getByTestId("federation-save").click();
    await page.getByTestId("federation-saved").waitFor({ state: "visible" });
    const sent = await storedAlignment(page);
    await check("saved-record-holds-the-typed-values", async () => {
      if (!sent.raw) throw Error("no alignment is stored");
      const rec = JSON.parse(sent.raw), [ra, rb] = rec.members;
      const want = (m, id, sceneSha) => ({ modelId: id, sceneSha256: sceneSha, version: m.version, discipline: m.discipline, units: "m", origin: m.origin, rotationDeg: m.rotation });
      const pick = (r) => ({ modelId: r.modelId, sceneSha256: r.sceneSha256, version: r.version, discipline: r.discipline, units: r.units, origin: r.origin, rotationDeg: r.rotationDeg });
      if (JSON.stringify(pick(ra)) !== JSON.stringify(want(A, "designed", ids1[0]))) throw Error(`stored A: ${JSON.stringify(pick(ra))}`);
      if (JSON.stringify(pick(rb)) !== JSON.stringify(want(B, "caroline", carolineSha))) throw Error(`stored B: ${JSON.stringify(pick(rb))}`);
      return { key: sent.key, bytes: sent.raw.length };
    });

    // ================= phase 3: reload, use the saved alignment
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await page.waitForTimeout(2000);
    await showDesignWithButton(page);
    await openFederation(page);
    const saved = page.getByTestId("federation-saved");
    await saved.waitFor({ state: "visible" });
    await saved.getByRole("button", { name: "Use saved alignment", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="federation-saved"]')?.getAttribute("data-federation-current") === "true", null, { timeout: 30000 }).catch(() => {});
    const savedText = (await saved.innerText()).replace(/\s+/g, " ");
    await check("reload-saved-list-states-everything", async () => {
      const want = [memberLine("A", sceneA.title, A, ids1[0]), memberLine("B", "Caroline's Farmhouse", B, carolineSha), "This saved alignment still describes both loaded models."];
      const missing = want.filter((t) => !savedText.includes(t));
      if (missing.length) throw Error(`the saved alignment does not read: ${missing.map(ascii).join(" || ")} -- it reads: ${ascii(savedText).slice(0, 500)}`);
      return { text: ascii(savedText).slice(0, 600) };
    });
    await check("reload-fields-are-back-exactly", async () => {
      const fa = await readFields(fieldsetA(page)), fb = await readFields(fieldsetB(page));
      if (JSON.stringify(fa) !== JSON.stringify({ version: A.version, discipline: A.discipline, origin: A.origin, rotation: A.rotation })) throw Error(`A fields ${JSON.stringify(fa)}`);
      if (JSON.stringify(fb) !== JSON.stringify({ version: B.version, discipline: B.discipline, origin: B.origin, rotation: B.rotation })) throw Error(`B fields ${JSON.stringify(fb)}`);
      const ids = await identities(page);
      if (JSON.stringify(ids) !== JSON.stringify(ids1)) throw Error("the identities after the reload are not the ones aligned");
      return { A: fa, B: fb };
    });
    await shot(page, "04-after-reload-saved-alignment.png", "After a reload: the saved alignment lists both models with versions, disciplines, origins and rotations, and matches both");
    await align(page);
    const pointA2 = await placePoint(page, "A", sceneA.slabCorner, A), pointB2 = await placePoint(page, "B", KNOWN_B, B);
    await shot(page, "05-after-reload-point-b.png", "After a reload: the same known point of B lands in the same place");
    await viewShot(page, "05v-after-reload-b-point-in-the-3d-view.png", "After a reload: the 3D view with the marker on model B again");
    await check("reload-points-stated", async () => ({ a: checkStated(pointA2, "A after reload"), b: checkStated(pointB2, "B after reload") }));
    await check("reload-points-drawn", async () => ({ a: checkDrawn(pointA2, "A after reload"), b: checkDrawn(pointB2, "B after reload") }));

    // ================= phase 4: the design moves on (Wall 2 raised): A's version moves on too, and the alignment is saved again
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    const tree = page.locator("details.arch-design-tree");
    if (!(await tree.evaluate((el) => el.open))) await tree.locator("summary").click();
    await tree.getByRole("button", { name: "Wall 2", exact: true }).click();
    const heightField = page.getByLabel("Wall height mm", { exact: true });
    await heightField.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("3000"); await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    await showDesignWithButton(page);
    await openFederation(page);
    const sceneA2 = await designScene(page);
    await page.waitForFunction(() => { const v = document.querySelector('[data-testid="federation-saved"]')?.getAttribute("data-federation-current"); return v === "true" || v === "false"; }, null, { timeout: 30000 }).catch(() => {});
    await page.getByTestId("federation-saved").getByRole("button", { name: "Use saved alignment", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-federation-saved-member="B"]')?.getAttribute("data-federation-state") === "matches", null, { timeout: 30000 }).catch(() => {});
    await shot(page, "06-design-edited-alignment-out-of-date.png", "Wall 2 raised in Design: the saved alignment says model A changed since it was aligned");
    await check("edit-marks-the-saved-alignment-out-of-date", async () => {
      const stateA = await page.locator('[data-federation-saved-member="A"]').getAttribute("data-federation-state");
      const stateB = await page.locator('[data-federation-saved-member="B"]').getAttribute("data-federation-state");
      const text = (await page.getByTestId("federation-saved").innerText()).replace(/\s+/g, " ");
      if (stateA !== "model-changed" || stateB !== "matches") throw Error(`states A=${stateA} B=${stateB}`);
      if (!/Out of date: align again and save, or load the models it was saved with\./.test(text)) throw Error(`verdict: ${ascii(text).slice(-160)}`);
      if (sceneA2.revision === sceneA.revision) throw Error("the design revision did not move");
      return { stateA, stateB, designRevision: [sceneA.revision, sceneA2.revision] };
    });
    await typeInto(page, fieldsetA(page).getByLabel("Version", { exact: true }), A_REV_B_VERSION);
    await align(page);
    await page.getByTestId("federation-save").click();
    await page.waitForFunction(() => document.querySelector('[data-testid="federation-saved"]')?.getAttribute("data-federation-current") === "true", null, { timeout: 30000 }).catch(() => {});
    const idsRevB = await identities(page);
    const resaved = await storedAlignment(page);
    await check("new-version-replaces-the-old-in-the-stored-record", async () => {
      const before = JSON.parse(sent.raw), now = JSON.parse(resaved.raw);
      if (now.members[0].version !== A_REV_B_VERSION) throw Error(`A's stored version is ${now.members[0].version}`);
      if (now.members[0].sceneSha256 !== idsRevB[0] || idsRevB[0] === ids1[0]) throw Error("A's stored revision is not the new design revision");
      if (JSON.stringify(now.members[1]) !== JSON.stringify(before.members[1])) throw Error("model B's stored member changed although only A was moved on");
      for (const k of ["modelId", "discipline", "origin", "rotationDeg", "units"]) if (JSON.stringify(now.members[0][k]) !== JSON.stringify(before.members[0][k])) throw Error(`A's stored ${k} changed: ${JSON.stringify(now.members[0][k])}`);
      return { from: [before.members[0].version, before.members[0].sceneSha256.slice(0, 12)], to: [now.members[0].version, now.members[0].sceneSha256.slice(0, 12)] };
    });
    await shot(page, "07-new-version-saved.png", "A moved on to Design rev B and the alignment saved again; both models match");
    await check("new-version-is-listed-as-matching", async () => {
      const text = (await page.getByTestId("federation-saved").innerText()).replace(/\s+/g, " ");
      const want = [memberLine("A", sceneA.title, { ...A, version: A_REV_B_VERSION }, idsRevB[0]), memberLine("B", "Caroline's Farmhouse", B, carolineSha), "This saved alignment still describes both loaded models."];
      const missing = want.filter((t) => !text.includes(t));
      if (missing.length) throw Error(`the saved alignment does not read: ${missing.map(ascii).join(" || ")} -- it reads: ${ascii(text).slice(0, 500)}`);
      return { text: ascii(text).slice(0, 600) };
    });

    // ================= phase 5: a project backup, restored in a fresh profile
    await openBackups(page);
    await page.getByLabel("Backup name", { exact: true }).fill("Alignment handoff");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    const downloadWait = page.waitForEvent("download", { timeout: 60000 });
    await page.locator(".backup-item").first().getByRole("button", { name: "Download", exact: true }).click();
    await (await downloadWait).saveAs(packagePath);
    const pkg = JSON.parse(readFileSync(packagePath, "utf8"));
    await check("backup-package-holds-the-alignment", async () => {
      if (pkg.records.modelFederation !== resaved.raw) throw Error(`records.modelFederation is ${pkg.records.modelFederation === null || pkg.records.modelFederation === undefined ? "absent" : "not the stored bytes"}`);
      const rec = JSON.parse(pkg.records.modelFederation);
      if (rec.members[0].version !== A_REV_B_VERSION || rec.members[1].version !== B.version || rec.members[0].discipline !== A.discipline || rec.members[1].discipline !== B.discipline) throw Error(`versions/disciplines in the package: ${rec.members.map((m) => `${m.version}/${m.discipline}`).join(", ")}`);
      if (/positions|indices|"objects"/.test(pkg.records.modelFederation)) throw Error("the record holds model geometry");
      return { bytes: pkg.records.modelFederation.length };
    });
    await P1.context.close(); P1 = null;
    P2 = await boot(browser, vp, baseUrl, errors);
    page = P2.page;
    await openBackups(page);
    await page.locator('input[aria-label="Import project backup file"]').setInputFiles(packagePath);
    await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: "Review restore impact" }).click();
    const restore = page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60000 });
    await restore.click();
    await page.waitForLoadState("domcontentloaded");
    const open = page.getByRole("button", { name: "Open workspace" });
    await open.waitFor({ timeout: 90000 });
    await open.click();
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
    await page.waitForTimeout(2500);
    const received = await storedAlignment(page);
    await check("restored-record-equals-the-sent-bytes", async () => {
      if (received.raw !== resaved.raw) throw Error(received.raw ? "the restored record differs from the sent bytes" : "the fresh profile has no saved alignment after the restore");
      if (received.key !== resaved.key) throw Error("the restored record is under another key");
      return { bytes: received.raw.length };
    });
    await showDesignWithButton(page);
    await openFederation(page);
    const savedP2 = page.getByTestId("federation-saved");
    const hasSaved = await savedP2.waitFor({ state: "visible", timeout: 12000 }).then(() => true, () => false);
    if (hasSaved) {
      await savedP2.getByRole("button", { name: "Use saved alignment", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-federation-saved-member="B"]')?.getAttribute("data-federation-state") === "matches", null, { timeout: 20000 }).catch(() => {});
    }
    await check("restored-list-states-everything", async () => {
      if (!hasSaved) throw Error("the fresh profile lists no saved alignment");
      const text = (await savedP2.innerText()).replace(/\s+/g, " ");
      const ids = await identities(page);
      const want = [memberLine("A", sceneA.title, { ...A, version: A_REV_B_VERSION }, idsRevB[0]), memberLine("B", "Caroline's Farmhouse", B, carolineSha), "This saved alignment still describes both loaded models."];
      const missing = want.filter((t) => !text.includes(t));
      if (missing.length) throw Error(`the restored alignment does not read: ${missing.map(ascii).join(" || ")} -- it reads: ${ascii(text).slice(0, 500)}`);
      if (ids[0] !== idsRevB[0]) throw Error("the restored design is not the revision the alignment was saved with");
      return { text: ascii(text).slice(0, 600) };
    });
    await shot(page, "08-restored-profile-saved-alignment.png", "A fresh profile after restoring the backup: the saved alignment with versions, disciplines, origins, rotations");
    let pointA3 = null, pointB3 = null, p2Error = null;
    try {
      if (!hasSaved) throw Error("the fresh profile has no saved alignment to calculate from");
      await align(page);
      pointA3 = await placePoint(page, "A", sceneA.slabCorner, A);
      pointB3 = await placePoint(page, "B", KNOWN_B, B);
      await shot(page, "09-restored-profile-point-b.png", "Restored profile: the known point of B lands where the hand calculation puts it");
      await viewShot(page, "09v-restored-b-point-in-the-3d-view.png", "Restored profile: the 3D view with the marker on model B");
    } catch (error) { p2Error = error; }
    await check("restored-points-stated", async () => { if (p2Error) throw p2Error; return { a: checkStated(pointA3, "A restored"), b: checkStated(pointB3, "B restored") }; });
    await check("restored-points-drawn", async () => { if (p2Error) throw p2Error; return { a: checkDrawn(pointA3, "A restored"), b: checkDrawn(pointB3, "B restored") }; });
  } catch (error) {
    run.journeyError = ascii(String(error?.message ?? error)).split("\n").slice(0, 4).join(" ");
    evidence.failures.push({ viewport: vp.name, error: run.journeyError });
    if (!red) console.error(error);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${ascii(e)}`));
    for (const p of [P1, P2]) await p?.context.close().catch(() => {});
    rmSync(packagePath, { force: true });
  }
}

const browser = await chromium.launch({ headless: true });
try { for (const vp of viewports) await runOne(browser, vp); } finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
for (const run of evidence.runs) run.failedChecks = run.checks.filter((c) => !c.pass).map((c) => c.id).sort();
if (red) {
  const matches = evidence.runs.map((run) => !run.journeyError && JSON.stringify(run.failedChecks) === JSON.stringify(expectFail));
  evidence.result = matches.length === viewports.length && matches.every(Boolean) ? "RED-AS-EXPECTED" : "NOT-AS-EXPECTED";
} else {
  evidence.result = evidence.runs.length === viewports.length && evidence.runs.every((run) => !run.journeyError && run.failedChecks.length === 0) && evidence.browserErrors.length === 0 ? "PASS" : "FAIL";
}
const file = join(import.meta.dirname, red ? `r12-explicit-red-${redName}.json` : "r12-explicit-green.json");
writeFileSync(file, JSON.stringify(evidence, null, 2).replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
console.log(JSON.stringify({ result: evidence.result, expectedFailing: red ? expectFail : undefined, perViewport: evidence.runs.map((r) => ({ name: r.name, passed: r.checks.filter((c) => c.pass).length, failed: r.failedChecks, journeyError: r.journeyError })), browserErrors: evidence.browserErrors.slice(0, 5) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exitCode = 1;
