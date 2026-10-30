// R-05 browser journey, every kind (w-field, 2026-10-30): "Picked object opens matching source evidence and assumptions".
// Extends w-services' r05-pick-evidence.mjs (copied unchanged beside this file), whose pointer picks all landed on roof planes.
// The bundled public Ruffles reconstruction, headless Playwright Chromium, desktop 1280x800 and tablet 834x1112.
//
// Aim, then a real pointer click: the canvas publishes its camera (data-camera-position / data-camera-target) and the parts it draws
// (data-visible-object-ids). This harness projects the triangles of the parts of each kind, read from public/models/ruffles/source-building.json,
// to screen points with the viewer's 36 degree perspective, checks the point is on the canvas (document.elementFromPoint), and clicks there with
// the mouse. A pick counts when the canvas then reports a part of a kind not yet picked (data-selected-part). The viewer's own raycast decides
// what is hit; a point hidden behind another part simply picks that part, or another point is tried.
// Views, in order, until every kind is picked: the opening view; Rear; Roof off; Front; Wall cutaway (each by a real click on its button).
//
// For each pick, against the model file (not the page):
//   - the inspector names the picked part (its label);
//   - the evidence list offers exactly that part's source references ("Page N . state", one per reference);
//   - the sheet shown is the first referenced page (label and image) and the highlighted region equals that reference's region as a share of
//     the sheet, to 0.1 %; the reference note is shown;
//   - "Source and assumptions" (opened by a real click the first time) lists the model's assumptions word for word and the PDF SHA-256.
// Every kind in the model must be picked at both sizes.
//
//   node r05-pick-kinds.mjs <base url> [--expect-red]     (--expect-red passes only if every viewport fails)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, openRuffles, repoRootOf, scrollCanvasIntoView, sha, viewports, RUFFLES_PDF } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const DOT = String.fromCharCode(0xb7);
const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8137/";
const red = process.argv.includes("--expect-red");
const runsName = red ? "runs-kinds-red" : "runs-kinds";
const MODEL_FILE = "public/models/ruffles/source-building.json";
const model = JSON.parse(readFileSync(join(repoRoot, MODEL_FILE), "utf8"));
const parts = new Map(model.objects.map((o) => [o.id, o]));
const KINDS = [...new Set(model.objects.map((o) => o.category))].sort();
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const evidence = { schema: "xray.r05.pick-every-kind/v1", baseUrl, mode: red ? "expected-red" : "green", startedAt: new Date().toISOString(),
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixtures: { pdf: { path: RUFFLES_PDF, sha256: sha(readFileSync(join(repoRoot, RUFFLES_PDF))) }, model: { path: MODEL_FILE, sha256: sha(readFileSync(join(repoRoot, MODEL_FILE))) } },
  input: "Playwright bundled Chromium headless; real pointer clicks on the canvas at projected points; real clicks on the view buttons and the assumptions summary",
  kinds: KINDS, runs: [], screenshots: [], failures: [], browserErrors: [] };
const SELECTOR = ".building-canvas canvas";
const FOV = 36; // the viewer's perspective camera (SourceBuildingViewer.tsx: new THREE.PerspectiveCamera(36, ...))
const VIEWS = [
  { name: "opening view", button: null },
  { name: "Rear", button: /^Rear$/ },
  { name: "Roof off", button: /^Roof on$/ },
  { name: "Front", button: /^Front$/ },
  { name: "Wall cutaway", button: /^Wall cutaway$/ },
];
const MAX_CLICKS_PER_VIEW = 260;

// ---- geometry: candidate points of each part (triangle centroids, largest triangles first)
const candidates = new Map();
for (const part of model.objects) {
  const p = part.positions, idx = part.indices ?? [...Array(p.length / 3).keys()];
  const tris = [];
  for (let i = 0; i + 2 < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ab = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], ac = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const cross = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const area = Math.hypot(...cross) / 2;
    if (area > 1e-6) tris.push({ area, at: [(p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3] });
  }
  tris.sort((x, y) => y.area - x.area);
  candidates.set(part.id, tris.slice(0, 24).map((t) => t.at));
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossV = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
/** World point to page pixels, for a camera at `position` looking at `target` (up = +y), on a canvas `rect`. */
function project(point, position, target, rect) {
  const f = unit(sub(target, position)), r = unit(crossV(f, [0, 1, 0])), u = crossV(r, f);
  const d = sub(point, position), z = dot(d, f);
  if (z <= 0.05) return null;
  const t = Math.tan((FOV / 2) * Math.PI / 180), aspect = rect.width / rect.height;
  const nx = dot(d, r) / z / (t * aspect), ny = dot(d, u) / z / t;
  if (Math.abs(nx) > 0.96 || Math.abs(ny) > 0.96) return null;
  return { x: rect.x + ((nx + 1) / 2) * rect.width, y: rect.y + ((1 - ny) / 2) * rect.height };
}

async function runOne(browser, vp) {
  const errors = [];
  const run = { name: vp.name, picks: [], views: [] };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const shot = async (file, label) => {
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const relative = `${runsName}/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  try {
    await openRuffles(page, repoRoot);
    const canvas = page.locator(SELECTOR).first();
    const inspector = page.locator('aside[aria-label="Building source evidence"]');
    const details = inspector.locator("details", { has: page.locator("summary", { hasText: "Source and assumptions" }) });
    const picked = new Map();

    async function verify(id, view, point) {
      const part = parts.get(id);
      assert.ok(part, `the picked id ${id} is a part of the model file`);
      const heading = (await inspector.locator("h2").innerText()).trim();
      const options = (await inspector.locator('[data-testid="catalog-source-evidence"] select option').allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
      const ref = part.sourceRefs[0], sheet = model.sourceSheets.find((s) => s.page === ref.page);
      const shown = await inspector.evaluate((aside) => {
        const label = aside.querySelector(".building-sheet-label b")?.textContent?.trim() ?? null;
        const img = aside.querySelector(".building-source-image img");
        const region = aside.querySelector(".building-source-region");
        const style = region ? { left: parseFloat(region.style.left), top: parseFloat(region.style.top), width: parseFloat(region.style.width), height: parseFloat(region.style.height) } : null;
        return { label, image: img?.getAttribute("src") ?? null, style, evidenceText: aside.querySelector('[data-testid="catalog-source-evidence"]')?.textContent?.replace(/\s+/g, " ") ?? "" };
      });
      if (!(await details.evaluate((d) => d.open))) { await details.locator("summary").scrollIntoViewIfNeeded(); await details.locator("summary").click(); }
      const assumptionsText = (await details.innerText()).replace(/\s+/g, " ");
      const expectedRegion = { left: (ref.region[0] / sheet.width) * 100, top: (ref.region[1] / sheet.height) * 100, width: ((ref.region[2] - ref.region[0]) / sheet.width) * 100, height: ((ref.region[3] - ref.region[1]) / sheet.height) * 100 };
      const n = run.picks.length + 1;
      // the inspector scrolled so the highlighted region is in the middle of what it shows (the name and references are in the record)
      await inspector.evaluate((aside) => { aside.scrollTo({ top: 0 }); aside.querySelector(".building-source-region")?.scrollIntoView({ block: "center", inline: "nearest" }); });
      await page.waitForTimeout(250);
      const file = `${String(n).padStart(2, "0")}-${part.category}-${id.replace(/[^a-z0-9-]/gi, "_")}.png`;
      await shot(file, `Pointer pick on a ${part.category} (${id}) in the ${view}: the inspector names it and shows its referenced sheet and region`);
      const record = { kind: part.category, id, view, point, heading, options, shown: { ...shown, evidenceText: shown.evidenceText.slice(0, 240) },
        expected: { label: part.label, options: part.sourceRefs.map((r) => `Page ${r.page} ${DOT} ${r.evidenceState}`), page: ref.page, image: sheet.image, region: expectedRegion, note: ref.note },
        assumptions: { count: model.assumptions.length, allShown: model.assumptions.every((t) => assumptionsText.includes(t.replace(/\s+/g, " "))), sha256Shown: assumptionsText.includes(model.source.sha256) }, capture: file };
      run.picks.push(record);
      assert.equal(heading, part.label, `${id}: the inspector names the picked part`);
      assert.deepEqual(options, record.expected.options, `${id}: the evidence list is the part's own source references`);
      assert.equal(shown.label, `Page ${ref.page}`, `${id}: the sheet shown is the referenced page`);
      assert.equal(shown.image, sheet.image, `${id}: the sheet image is that page`);
      assert.ok(shown.style, `${id}: the referenced region is highlighted on the sheet`);
      for (const key of ["left", "top", "width", "height"]) assert.ok(Math.abs(shown.style[key] - expectedRegion[key]) < 0.1, `${id}: region ${key} ${shown.style[key]} vs ${expectedRegion[key]}`);
      assert.ok(shown.evidenceText.includes(ref.note), `${id}: the reference note is shown`);
      assert.ok(record.assumptions.allShown, `${id}: every model assumption is listed`);
      assert.ok(record.assumptions.sha256Shown, `${id}: the PDF SHA-256 is listed`);
    }

    for (const view of VIEWS) {
      if (picked.size === KINDS.length) break;
      if (view.button) {
        const button = page.locator('[role="toolbar"] button').filter({ hasText: view.button }).first();
        await button.scrollIntoViewIfNeeded(); await button.click(); await page.waitForTimeout(1200);
      }
      await scrollCanvasIntoView(page, SELECTOR);
      const state = await canvas.evaluate((c) => ({ roof: c.dataset.roof, cutaway: c.dataset.cutaway, projection: c.dataset.projection, visible: JSON.parse(c.dataset.visibleObjectIds || "[]") }));
      const visible = new Set(state.visible);
      const viewLog = { view: view.name, roof: state.roof, cutaway: state.cutaway, projection: state.projection, visibleParts: visible.size, clicks: 0, picked: [] };
      run.views.push(viewLog);
      let clicks = 0, previous = await canvas.getAttribute("data-selected-part");
      for (const kind of KINDS) {
        if (picked.has(kind)) continue;
        const ids = model.objects.filter((o) => o.category === kind && visible.has(o.id)).map((o) => o.id);
        // round-robin over the parts of this kind, so one hidden part does not use up the attempts
        const queue = [];
        for (let k = 0; k < 24; k++) for (const id of ids) { const c = candidates.get(id)[k]; if (c) queue.push(c); }
        let tries = 0;
        for (const point of queue) {
          if (picked.has(kind) || tries >= 40 || clicks >= MAX_CLICKS_PER_VIEW) break;
          const cam = await canvas.evaluate((c) => ({ position: c.dataset.cameraPosition.split(",").map(Number), target: c.dataset.cameraTarget.split(",").map(Number), rect: c.getBoundingClientRect().toJSON() }));
          const at = project(point, cam.position, cam.target, cam.rect);
          if (!at) continue;
          const onCanvas = await page.evaluate(({ x, y, sel }) => document.elementFromPoint(x, y) === document.querySelector(sel), { x: at.x, y: at.y, sel: SELECTOR });
          if (!onCanvas) continue;
          tries += 1; clicks += 1;
          await page.mouse.click(at.x, at.y);
          await page.waitForTimeout(160);
          const id = await canvas.getAttribute("data-selected-part");
          if (!id || id === previous) { previous = id; continue; }
          previous = id;
          const hitKind = parts.get(id)?.category;
          if (!hitKind || picked.has(hitKind)) continue;
          picked.set(hitKind, id);
          viewLog.picked.push(`${hitKind}:${id}`);
          await page.waitForTimeout(300);
          await verify(id, view.name, { x: Math.round(at.x), y: Math.round(at.y) });
          await scrollCanvasIntoView(page, SELECTOR);
        }
      }
      viewLog.clicks = clicks;
    }
    run.missing = KINDS.filter((k) => !picked.has(k));
    assert.deepEqual(run.missing, [], `every kind was picked by pointer (missing: ${run.missing.join(", ")})`);
    await details.scrollIntoViewIfNeeded();
    await shot("13-assumptions-open.png", "Source and assumptions, open with the last pick: the PDF SHA-256 and every assumption of the model");
    if (errors.length) throw Error(`browser errors: ${errors.join(" | ")}`);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    await context.close();
  }
}

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    try { await runOne(browser, vp); }
    catch (error) { evidence.failures.push({ viewport: vp.name, error: String(error?.message ?? error).split("\n").slice(0, 4).join(" ") }); }
  }
} finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.result = red ? (evidence.failures.length === viewports.length ? "RED-AS-EXPECTED" : "NOT-RED") : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(import.meta.dirname, red ? "r05-kinds-red.json" : "r05-kinds-green.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, picks: evidence.runs.map((r) => ({ name: r.name, picks: r.picks.map((p) => `${p.kind}:${p.id}@${p.view}`), views: r.views.map((v) => `${v.view}:${v.clicks}`) })) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
