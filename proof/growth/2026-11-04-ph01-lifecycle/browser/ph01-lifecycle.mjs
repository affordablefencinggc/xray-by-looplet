// PH-01 Element lifecycle status: existing, demolished, new and repaired elements stay visually and quantitatively distinct.
// One journey on the built-in synthetic demonstration design (Courtyard studio), at desktop 1280x800 and tablet 834x1112.
//   node ph01-lifecycle.mjs <baseUrl> [green|--expect-red[=variant]] [--viewport=desktop|tablet]
// Every figure the page shows is compared with a figure this file computes itself from the design geometry (design constants below,
// checked against the stored project first); nothing expected is read back from the app. A failed check is recorded and the journey
// continues. --expect-red applies one named deliberate break to application source, runs both sizes, requires exactly the checks tagged
// for that variant to fail, then restores every edited file byte for byte.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import clipping from "polygon-clipping";
import { boot, openDesignWorkspace, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const here = import.meta.dirname;
const packageDir = dirname(here);
const repoRoot = resolve(packageDir, "..", "..", "..");
const PACKAGE_REL = "proof/growth/2026-11-04-ph01-lifecycle";
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8124/";
const redArg = process.argv.find((a) => a.startsWith("--expect-red"));
const red = !!redArg;
const variant = red ? (redArg.includes("=") ? redArg.split("=")[1] : "all-layers") : "green";
const onlyViewport = (process.argv.find((a) => a.startsWith("--viewport=")) ?? "").slice(11);
const runViewports = onlyViewport ? viewports.filter((v) => v.name.startsWith(onlyViewport)) : viewports;
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x").replace(/→/g, "->").replace(/…/g, "...")
  .replace(/³/g, "3").replace(/‘|’/g, "'").replace(/“|”/g, '"').replace(/[^\t\n\r -~]/g, "?");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch (e) { return "git-error: " + e.message; } };
const outsideChanges = () => git(["status", "--porcelain", "--", ".", ":(exclude)" + PACKAGE_REL]);

// ---------------------------------------------------------------- the design, written out here (inputs, not app outputs)
// Courtyard studio demonstration: one level 2700 mm high; four perimeter walls (110 solid brickwork + 50 void cavity) chained
// counter-clockwise from (0,0), one internal wall (90 solid lining) at x = 6000; a door and a window and an internal door; a slab; a roof.
const LEVEL_H = 2700;
const BRICK = [{ t: 110, solid: true }, { t: 50, solid: false }];
const LINING = [{ t: 90, solid: true }];
const SPEC = {
  walls: [
    { name: "Wall 1", a: [0, 0], b: [9000, 0], layers: BRICK, status: "existing", ref: "Synthetic survey S-PH01 p1 south wall retained" },
    { name: "Wall 2", a: [9000, 0], b: [9000, 6000], layers: BRICK, status: "demolished", ref: "Synthetic survey S-PH01 p2 east wall removed" },
    { name: "Wall 3", a: [9000, 6000], b: [0, 6000], layers: BRICK, status: "new", ref: "Synthetic brief B-PH01 item 3 new north wall" },
    { name: "Wall 4", a: [0, 6000], b: [0, 0], layers: BRICK, status: "repaired", ref: "Synthetic survey S-PH01 p4 west wall repaired", repair: { height: 2400, ref: "Synthetic survey S-PH01 p4 before-repair height" } },
    { name: "Wall 5", a: [6000, 0], b: [6000, 6000], layers: LINING, status: "existing", ref: "Synthetic survey S-PH01 p5 internal wall retained" },
  ],
  openings: [
    { tag: "W01", wall: "Wall 1", offset: 3000, width: 2400, height: 1400, sill: 1000, status: "existing", ref: "Synthetic survey S-PH01 p6 window retained" },
    { tag: "D01", wall: "Wall 3", offset: 4500, width: 1800, height: 2400, sill: 0, status: "new", ref: "Synthetic brief B-PH01 item 4 new door" },
    { tag: "D02", wall: "Wall 5", offset: 3000, width: 870, height: 2100, sill: 0, status: "demolished", ref: "Synthetic survey S-PH01 p7 door removed", infill: "Synthetic brief B-PH01 item 5 door opening infilled" },
  ],
  slab: { name: "Ground slab", status: "repaired", ref: "Synthetic survey S-PH01 p8 slab cracks repaired" },
  roof: { name: "Main roof", status: "new", ref: "Synthetic brief B-PH01 item 6 new roof" },
};
const ELEMENTS = [
  ...SPEC.walls.map((w) => ({ name: w.name, kind: "wall", status: w.status, ref: w.ref })),
  ...SPEC.openings.map((o) => ({ name: o.tag, kind: "opening", status: o.status, ref: o.ref })),
  { name: SPEC.slab.name, kind: "slab", status: SPEC.slab.status, ref: SPEC.slab.ref },
  { name: SPEC.roof.name, kind: "roof", status: SPEC.roof.status, ref: SPEC.roof.ref },
];
const STATUSES = ["unassigned", "existing", "demolished", "new", "repaired"];
const LABEL = { unassigned: "Unassigned", existing: "Existing", demolished: "Demolished", new: "New", repaired: "Repaired" };
const countBy = (list) => Object.fromEntries(STATUSES.map((s) => [s, list.filter((e) => (e.status ?? "unassigned") === s).length]));
const EXPECT_COUNTS = countBy(ELEMENTS);                                   // 0 / 3 / 2 / 3 / 2, counted from the table above
const EXPECT_COUNTS_ROOF_HIDDEN = countBy(ELEMENTS.filter((e) => e.kind !== "roof"));

// ---------------------------------------------------------------- independent geometry (polygon-clipping only does boolean maths)
const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const thick = (w) => w.layers.reduce((s, l) => s + l.t, 0);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const ringArea = (r) => { let s = 0; for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return Math.abs(s) / 2; };
const area = (mp) => mp.reduce((s, poly) => s + ringArea(poly[0]) - poly.slice(1).reduce((a, h) => a + ringArea(h), 0), 0);
const union = (...ps) => { const ne = ps.filter((p) => p.length); return ne.length ? clipping.union(ne[0], ...ne.slice(1)) : []; };
const diff = (a, b) => (!a.length ? [] : !b.length ? a : clipping.difference(a, b));
const inter = (a, b) => (!a.length || !b.length ? [] : clipping.intersection(a, b));
const closeRing = (r) => [...r, r[0]];

function present(stage) {
  const walls = SPEC.walls.filter((w) => (stage === "before" ? w.status !== "new" : w.status !== "demolished"))
    .map((w) => ({ ...w, height: stage === "before" && w.repair ? w.repair.height : LEVEL_H }));
  // before: a new opening is absent; proposed: a demolished opening is infilled (absent). A hosted opening goes with a removed host.
  const openings = SPEC.openings.filter((o) => walls.some((w) => w.name === o.wall) && (stage === "before" ? o.status !== "new" : o.status !== "demolished"));
  return { walls, openings };
}
// A wall layer outline: a quadrilateral, mitred to the one equal-thickness neighbour chained to this end when that neighbour is in the stage.
function layerPolygon(w, walls, lo, hi) {
  const d = unit(w.a, w.b), n = [-d[1], d[0]];
  const corner = (at, off) => {
    const nbs = walls.filter((o) => o !== w && Math.abs(thick(o) - thick(w)) < 0.001 && (dist(o.a, at) < 0.001 || dist(o.b, at) < 0.001));
    if (nbs.length !== 1) return [at[0] + n[0] * off, at[1] + n[1] * off];
    const o = nbs[0], od = unit(o.a, o.b), on = [-od[1], od[0]];
    const chained = dist(o.a, at) < 0.001 ? dist(w.b, at) < 0.001 : dist(w.a, at) < 0.001;   // o starts where w ends, or o ends where w starts
    if (!chained) throw Error("only chained corners are modelled");
    return [at[0] + (n[0] + on[0]) * off, at[1] + (n[1] + on[1]) * off];
  };
  return [[closeRing([corner(w.a, lo), corner(w.b, lo), corner(w.b, hi), corner(w.a, hi)])]];
}
function cutRect(w, o, lo, hi) {
  const d = unit(w.a, w.b), n = [-d[1], d[0]], s0 = o.offset - o.width / 2, s1 = o.offset + o.width / 2;
  const P = (s, off) => [w.a[0] + d[0] * s + n[0] * off, w.a[1] + d[1] * s + n[1] * off];
  return [[closeRing([P(s0, lo - 1), P(s1, lo - 1), P(s1, hi + 1), P(s0, hi + 1)])]];
}
function wallSolidAtHeight(w, openings, walls, z) {
  const T = thick(w); let off = -T / 2; const parts = [];
  for (const l of w.layers) {
    if (l.solid) {
      let p = layerPolygon(w, walls, off, off + l.t);
      for (const o of openings.filter((o) => o.wall === w.name && z > o.sill && z < o.sill + o.height)) p = diff(p, cutRect(w, o, off, off + l.t));
      parts.push(p);
    }
    off += l.t;
  }
  return union(...parts);
}
/** Volumes in m3 of one stage, by category: pure existing/demolished/new/repaired, the shared junction, the total, and each wall alone. */
function stageVolumes(stage) {
  const { walls, openings } = present(stage);
  const zs = [...new Set([0, ...walls.map((w) => w.height), ...openings.flatMap((o) => [o.sill, o.sill + o.height])])].sort((a, b) => a - b);
  const v = { total: 0, existing: 0, demolished: 0, new: 0, repaired: 0, shared: 0, perWall: {} };
  for (let i = 0; i + 1 < zs.length; i++) {
    const mid = (zs[i] + zs[i + 1]) / 2, bandM = (zs[i + 1] - zs[i]) / 1e9;
    const cat = Object.fromEntries(["existing", "demolished", "new", "repaired"].map((s) => [s, []]));
    const all = [];
    for (const w of walls) {
      if (mid >= w.height) continue;
      const p = wallSolidAtHeight(w, openings, walls, mid);
      if (!p.length) continue;
      cat[w.status].push(p); all.push(p);
      v.perWall[w.name] = (v.perWall[w.name] ?? 0) + area(p) * bandM;
    }
    const U = Object.fromEntries(Object.keys(cat).map((s) => [s, union(...cat[s])]));
    v.total += area(union(...all)) * bandM;
    const keys = Object.keys(U);
    let shared = [];
    for (let a = 0; a < keys.length; a++) for (let b = a + 1; b < keys.length; b++) shared = union(shared, inter(U[keys[a]], U[keys[b]]));
    v.shared += area(shared) * bandM;
    for (const k of keys) v[k] += area(diff(U[k], union(...keys.filter((o) => o !== k).map((o) => U[o])))) * bandM;
  }
  return v;
}
// Hand-worked closed forms (mm, then m3) for the same figures, derived on paper from the trapezoid and rectangle areas; the clipping run must agree.
//   brick ring layer is 110 mm: mitred wall side = (outer + inner length)/2 x 110; a square end shortens that side.
const HAND = (() => {
  const wall1Before = (9160 + 8940) / 2 * 110 * 2700 - 2400 * 110 * 1400;       // mitred both ends, window cut 2400 x 1400 through 110
  const wall5Before = 90 * 6000 * 2700 - 870 * 90 * 2100;                         // lining, door cut 870 x 2100 through 90
  const overlap15 = 90 * 30 * 2700;                                              // lining x brick overlap, y 0 to 30
  const wall2Before = (6080 + 5970) / 2 * 110 * 2700;                            // east wall, square at the north end
  const wall4Before = (6080 + 5970) / 2 * 110 * 2400;                            // west wall, 2400 high before repair, square at the north end
  const wall1Prop = (9080 + 8970) / 2 * 110 * 2700 - 2400 * 110 * 1400;          // square at the east end
  const wall5Prop = 90 * 6000 * 2700;                                            // door infilled
  const wall3Prop = (9080 + 8970) / 2 * 110 * 2700 - 1800 * 110 * 2400;          // new north wall, door cut
  const wall4Prop = (6160 + 5940) / 2 * 110 * 2700;                              // mitred both ends
  const sharedProp = 90 * 30 * 2700;                                             // new brick x existing lining at the north end
  return {
    before: { existing: (wall1Before + wall5Before - overlap15) / 1e9, demolished: wall2Before / 1e9, repaired: wall4Before / 1e9, shared: 0 },
    proposed: { existing: (wall1Prop + wall5Prop - overlap15 - 0) / 1e9 - sharedProp / 1e9 + 0, new: (wall3Prop - sharedProp) / 1e9, repaired: wall4Prop / 1e9, shared: sharedProp / 1e9 },
    wall3Net: wall3Prop / 1e9, wall4Net: wall4Prop / 1e9,
  };
})();
// Demolition and salvage schedule figures use their own simpler definition (centre-line length x full thickness x height); written from that.
const DEMO = (() => {
  const w2 = SPEC.walls[1], len = 6000, T = thick(w2), brick = 110, d2 = SPEC.openings[2], T5 = 90;
  const wallVol = (len * T * LEVEL_H) / 1e9, wallArea = (len * LEVEL_H) / 1e6, doorVol = (d2.width * T5 * d2.height) / 1e9, doorArea = (d2.width * d2.height) / 1e6;
  return { wallVol, wallArea, doorVol, doorArea, totalVol: wallVol + doorVol, totalArea: wallArea + doorArea, netSalvage: (len * brick * LEVEL_H) / 1e9 + doorVol };
})();
const REPAIR_DELTA = (6000 * 160 * (LEVEL_H - SPEC.walls[3].repair.height)) / 1e9;
// Elements a stage leaves out: the elements of that stage's removed status, an opening of a removed host, and a dimension drawn on a removed wall.
const DIMENSION_WALLS = ["Wall 1", "Wall 2", "Wall 3", "Wall 4"];      // the demonstration dimensions the four perimeter walls
const EXCLUDED = (() => {
  const removedBefore = ELEMENTS.filter((e) => e.status === "new"), removedProposed = ELEMENTS.filter((e) => e.status === "demolished");
  const dims = (status) => DIMENSION_WALLS.filter((n) => SPEC.walls.find((w) => w.name === n).status === status).length;
  return { before: removedBefore.length + dims("new"), proposed: removedProposed.length + dims("demolished") };
})();
const EXPECT = { before: stageVolumes("before"), proposed: stageVolumes("proposed") };
if (process.argv.includes("--figures")) { console.log(JSON.stringify({ EXPECT, HAND, DEMO, REPAIR_DELTA, EXCLUDED, EXPECT_COUNTS, EXPECT_COUNTS_ROOF_HIDDEN }, null, 1)); process.exit(0); }

// ---------------------------------------------------------------- deliberate breaks (expected-red), one named variant each
const LA = "src/studio/architect/lifecycleAppearance.ts", LC = "src/studio/architect/lifecycle.ts", AQ = "src/studio/architect/alterationQuantities.ts",
  AS = "src/studio/architect/alterationStage.ts", SC = "src/studio/architect/alterationSchedules.ts";
const EDITS = {
  "legend-count": { file: LA, from: 'const add = (status: LifecycleStatus | undefined) => { counts[status ?? "unassigned"] += 1; };', to: 'const add = (status: LifecycleStatus | undefined) => { counts[(status === "demolished" ? "new" : status) ?? "unassigned"] += 1; };' },
  "colour": { file: LA, from: 'demolished: { label: "Demolished", color: "#b54c48" },', to: 'demolished: { label: "Demolished", color: "#287a62" },' },
  "colour-existing": { file: LA, from: 'existing: { label: "Existing", color: "#3b6f91" },', to: 'existing: { label: "Existing", color: "#7e858a" },' },
  "colour-demolished": { file: LA, from: 'demolished: { label: "Demolished", color: "#b54c48" },', to: 'demolished: { label: "Demolished", color: "#7e858a" },' },
  "colour-new": { file: LA, from: 'new: { label: "New", color: "#287a62" },', to: 'new: { label: "New", color: "#7e858a" },' },
  "colour-repaired": { file: LA, from: 'repaired: { label: "Repaired", color: "#a66d17" },', to: 'repaired: { label: "Repaired", color: "#7e858a" },' },
  "panel-schedule": { file: LC, from: 'const status = element.lifecycle?.status ?? "unassigned";', to: 'const status = (element.lifecycle?.status === "demolished" ? "new" : element.lifecycle?.status) ?? "unassigned";' },
  "breakdown": { file: AQ, from: 'else if (status === "demolished") demolishedPolygons.push(raw);', to: 'else if (status === "demolished") newPolygons.push(raw);' },
  "stage-resolver": { file: AS, from: 'const included = stage === "before" ? element.lifecycle!.status !== "new" : element.lifecycle!.status !== "demolished";', to: 'const asNew = element.lifecycle!.status === "demolished" ? "new" : element.lifecycle!.status; const included = stage === "before" ? asNew !== "new" : asNew !== "demolished";' },
  "demolition-walls": { file: SC, from: 'const demolishedWalls = p.walls.filter((w) => w.lifecycle?.status === "demolished");', to: 'const demolishedWalls = p.walls.filter((w) => (w.lifecycle?.status === "demolished" ? "new" : w.lifecycle?.status) === "demolished");' },
  "demolition-openings": { file: SC, from: 'const demolishedOpenings = p.openings.filter((o) => o.lifecycle?.status === "demolished");', to: 'const demolishedOpenings = p.openings.filter((o) => (o.lifecycle?.status === "demolished" ? "new" : o.lifecycle?.status) === "demolished");' },
  "materials-status": { file: SC, from: 'const status = w.lifecycle?.status;', to: 'const status = w.lifecycle?.status === "demolished" ? "new" : w.lifecycle?.status;' },
};
const VARIANTS = {
  "all-layers": ["legend-count", "colour", "panel-schedule", "breakdown", "stage-resolver", "demolition-walls", "demolition-openings", "materials-status"],
  "legend-count": ["legend-count"],
  "colour": ["colour"],
  "one-colour": ["colour-existing", "colour-demolished", "colour-new", "colour-repaired"],
  "panel-schedule": ["panel-schedule"],
  "breakdown": ["breakdown"],
  "stage-resolver": ["stage-resolver"],
  "demolition-schedule": ["demolition-walls", "demolition-openings"],
  "materials-status": ["materials-status"],
};
// Which checks each variant must turn red (and no others). A check absent from the map must pass in every variant.
const A = "all-layers";
const TAGS = {
  "panel-counts": ["panel-schedule", A], "panel-rows": ["panel-schedule", A], "csv-rows": ["panel-schedule", A],
  "legend-counts-roof-on": ["legend-count", A], "legend-counts-roof-off": ["legend-count", A],
  "legend-swatches-distinct": ["colour", "one-colour", A],
  "hue-existing-present": ["one-colour"], "hue-demolished-present": ["colour", "one-colour", A], "hue-new-present": ["one-colour"], "hue-repaired-present": ["one-colour"],
  "hue-roof-new-shown-green": ["one-colour"], "hue-new-gone-when-proposed-hidden": ["colour", "one-colour", A], "hue-demolished-gone-when-before-hidden": ["colour", "one-colour", A],
  "colors-off-removes-all-four-hues": ["colour", "one-colour", A],
  "breakdown-headline": ["stage-resolver", A], "breakdown-existing": ["stage-resolver", A], "breakdown-demolished": ["breakdown", "stage-resolver", A],
  "breakdown-new": ["stage-resolver", A], "breakdown-parts-sum-to-total": ["breakdown", "stage-resolver"],
  "stage-excluded-counts": ["stage-resolver", A], "stage-openings-schedule": ["stage-resolver", A],
  "demolition-schedule": ["demolition-schedule", A], "salvage-schedule": ["demolition-schedule", A], "materials-schedule": ["stage-resolver", A],
  "reload-panel-counts": ["panel-schedule", A], "reload-legend-counts": ["legend-count", A],
  "reload-figures-same": ["breakdown", "stage-resolver", A],
};
const expectedFailing = (v) => Object.entries(TAGS).filter(([, vs]) => vs.includes(v)).map(([id]) => id).sort();

// ---------------------------------------------------------------- evidence
const evidence = {
  schema: "xray.ph01.lifecycle/v1", mode: red ? "expect-red" : "green", variant, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/ph01-lifecycle.mjs", sha256: sha(readFileSync(new URL(import.meta.url))) },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: outsideChanges() },
  expected: { counts: EXPECT_COUNTS, countsRoofHidden: EXPECT_COUNTS_ROOF_HIDDEN, volumesM3: EXPECT, hand: HAND, demolition: DEMO, repairDeltaM3: REPAIR_DELTA, excluded: EXCLUDED },
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const near = (a, b, tol = 1e-6) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
const fmt = (n) => (n === null ? "none" : String(Math.round(n * 1e6) / 1e6));
const outDirName = red ? `runs-expect-red-${variant}` : "runs-green";
let shotIndex = 0;

// ---------------------------------------------------------------- page readers
const canvasSel = 'canvas[aria-label="Live architectural 3D model"]';
const legendSel = '[data-testid="architect-lifecycle-legend"]';
async function legend(page) {
  return page.locator(legendSel + " li").evaluateAll((lis) => lis.map((li) => {
    const sw = li.querySelector(".architect-lifecycle-swatch");
    return { label: li.children[1].textContent.trim(), count: Number(li.querySelector("b").textContent), color: getComputedStyle(sw).backgroundColor };
  }));
}
const legendCounts = (rows) => Object.fromEntries(rows.map((r) => [r.label.toLowerCase(), r.count]));
async function panelCounts(page) {
  const o = await page.locator(".alteration-counts > div").evaluateAll((ds) => Object.fromEntries(ds.map((d) => [d.querySelector("dt").textContent.trim().toLowerCase(), Number(d.querySelector("dd").textContent)])));
  return o;
}
async function panelRows(page) {
  return page.locator(".alteration-table tbody tr").evaluateAll((trs) => trs.map((tr) => ({ name: tr.querySelector("button").textContent.trim(), kind: tr.querySelector("small").textContent.split("·")[0].trim(), status: tr.children[1].textContent.trim(), ref: tr.children[2].textContent.trim() })));
}
async function stored(page) {
  return page.evaluate(() => {
    const id = document.querySelector(`canvas[aria-label="Live architectural 3D model"]`)?.dataset.projectId ?? null;
    const raw = id ? localStorage.getItem(`xray:architect:v1:${encodeURIComponent(id)}`) : null;
    return { id, project: raw ? JSON.parse(raw) : null };
  });
}
function lifecycleOf(project) {
  const wallName = new Map(project.walls.map((w) => [w.id, w.name]));
  const out = {};
  for (const w of project.walls) out[w.name] = { status: w.lifecycle?.status ?? null, reference: w.lifecycle?.reference ?? null, repair: w.repairBasis ? { height: w.repairBasis.height, reference: w.repairBasis.reference } : null };
  for (const o of project.openings) out[o.tag] = { status: o.lifecycle?.status ?? null, reference: o.lifecycle?.reference ?? null, host: wallName.get(o.wallId), disposition: o.demolitionDisposition ? { kind: o.demolitionDisposition.kind, reference: o.demolitionDisposition.reference } : null };
  for (const s of project.slabs) out[s.name] = { status: s.lifecycle?.status ?? null, reference: s.lifecycle?.reference ?? null };
  for (const r of project.roofs) out[r.name] = { status: r.lifecycle?.status ?? null, reference: r.lifecycle?.reference ?? null };
  return out;
}
async function waitStored(page, revisionAtLeast) {
  await page.waitForFunction((rev) => {
    const c = document.querySelector(`canvas[aria-label="Live architectural 3D model"]`); if (!c) return false;
    const raw = localStorage.getItem(`xray:architect:v1:${encodeURIComponent(c.dataset.projectId)}`); if (!raw) return false;
    const stored = JSON.parse(raw).revision, shown = Number(document.querySelector("section.architect-workspace")?.dataset.designRevision);
    return stored === shown && stored >= rev;
  }, revisionAtLeast, { timeout: 20000 });
}
/** Every distinct fill and stroke the 2D plan paints with (computed style, so a stylesheet colour counts too). */
const planPaints = (page) => page.locator("svg.architect-plan").evaluate((svg) => {
  const set = new Set();
  for (const el of svg.querySelectorAll("*")) { const cs = getComputedStyle(el); for (const v of [cs.fill, cs.stroke]) if (v && v !== "none") set.add(v); }
  return [...set].sort();
});
const workspaceRevision = (page) => page.locator("section.architect-workspace").evaluate((s) => Number(s.dataset.designRevision));
/** Counts pixels of the 3D canvas by colour family (hue bands of strongly coloured pixels); the source-material tan is too weakly saturated to count. */
async function hues(page) {
  return page.evaluate((sel) => {
    const c = document.querySelector(sel), w = c.width, h = c.height, o = document.createElement("canvas"); o.width = w; o.height = h;
    const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
    const d = x.getImageData(0, 0, w, h).data, counts = { red: 0, amber: 0, green: 0, blue: 0 };
    for (let k = 0; k < d.length; k += 4) {
      const r = d[k] / 255, g = d[k + 1] / 255, b = d[k + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = mx, s = mx === 0 ? 0 : (mx - mn) / mx;
      if (s < 0.4 || v < 0.2) continue;
      let hue; const dl = mx - mn;
      if (mx === r) hue = ((g - b) / dl) % 6; else if (mx === g) hue = (b - r) / dl + 2; else hue = (r - g) / dl + 4;
      hue = (hue * 60 + 360) % 360;
      if (hue >= 345 || hue < 15) counts.red++; else if (hue >= 25 && hue < 50) counts.amber++; else if (hue >= 140 && hue < 190) counts.green++; else if (hue >= 190 && hue < 240) counts.blue++;
    }
    return { w, h, area: w * h, counts };
  }, canvasSel);
}
const frac = (hu, k) => hu.counts[k] / hu.area;
const csvParse = (text) => {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { row.push(cell); cell = ""; } else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1);
};

// ---------------------------------------------------------------- the journey
async function journey(browser, vp) {
  const errors = [], checks = [], figures = {};
  const check = (id, ok, detail) => { checks.push({ id, ok: !!ok, detail: clean(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900) }); console.log(`[${vp.name}] ${ok ? "ok  " : "FAIL"} ${id}`); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { check("step-" + name + "-completed", false, e instanceof Error ? e.message : String(e)); } };
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  // A viewport capture scrolls the named element to the middle of the window; { element: true } captures the whole element instead
  // (used where the element is taller than the window, so the model, its legend and its filters are all in one picture).
  const shot = async (label, selector, { inRed = false, element = false, block = "center" } = {}) => {
    if (red && !inRed) return;
    shotIndex++;
    const rel = `${outDirName}/${vp.name}/${String(shotIndex).padStart(2, "0")}-${label}.png`, path = join(packageDir, rel);
    mkdirSync(dirname(path), { recursive: true });
    let bytes;
    if (element) {
      const el = page.locator(selector).first();
      // the 3D box is itself a scroller (canvas, legend, filters): show it from its top, where the model is
      if (selector === ".architect-3d") await el.evaluate((box) => { box.scrollTop = 0; });
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(350);
      bytes = await el.screenshot({ path });
    } else {
      if (selector) await page.locator(selector).first().evaluate((el, b) => el.scrollIntoView({ block: b, behavior: "instant" }), block);
      await page.waitForTimeout(350);
      bytes = await page.screenshot({ path, fullPage: false });
      if (bytes.readUInt32BE(16) !== vp.width || bytes.readUInt32BE(20) !== vp.height) throw Error("capture size is not the viewport");
    }
    evidence.screenshots.push({ file: rel, viewport: vp.name, element, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes: bytes.length, sha256: sha(bytes) });
  };
  shotIndex = 0;
  let breakInfo = null;
  const reopenWorkspace = async () => {
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.locator(canvasSel).waitFor({ timeout: 90000 });
    await page.locator(legendSel).waitFor();
    await page.waitForTimeout(1500);
  };
  try {
    await openDesignWorkspace(page);
    await page.locator(legendSel).waitFor();
    // the inputs are the design the expectations were written from
    await step("design-inputs", async () => {
      const { project } = await stored(page);
      const byId = new Map(project.walls.map((w) => [w.id, w.name]));
      const ok = project.levels.length === 1 && project.levels[0].height === LEVEL_H && project.levels[0].elevation === 0
        && project.walls.length === 5 && project.openings.length === 3 && project.slabs.length === 1 && project.roofs.length === 1
        && SPEC.walls.every((w) => { const s = project.walls.find((x) => x.name === w.name); return s && s.a.join() === w.a.join() && s.b.join() === w.b.join() && s.height === LEVEL_H && s.layers.filter((l) => l.kind === "solid").map((l) => l.thickness).join() === w.layers.filter((l) => l.solid).map((l) => l.t).join() && s.layers.reduce((a, l) => a + l.thickness, 0) === thick(w); })
        && SPEC.openings.every((o) => { const s = project.openings.find((x) => x.tag === o.tag); return s && byId.get(s.wallId) === o.wall && s.offset === o.offset && s.width === o.width && s.height === o.height && s.sill === o.sill; })
        && project.dimensions.length === 4 && project.dimensions.every((dm) => DIMENSION_WALLS.includes(byId.get(dm.wallId)))
        && [...project.walls, ...project.openings, ...project.slabs, ...project.roofs].every((e) => !e.lifecycle);
      check("design-inputs-match-constants", ok, { walls: project.walls.length, openings: project.openings.length, dimensions: project.dimensions.length });
    });
    // ---- the hand-worked and clipping figures agree before the page is compared with either
    check("independent-figures-agree", near(EXPECT.before.existing, HAND.before.existing) && near(EXPECT.before.demolished, HAND.before.demolished) && near(EXPECT.before.repaired, HAND.before.repaired)
      && near(EXPECT.proposed.existing, HAND.proposed.existing) && near(EXPECT.proposed.new, HAND.proposed.new) && near(EXPECT.proposed.repaired, HAND.proposed.repaired) && near(EXPECT.proposed.shared, HAND.proposed.shared)
      && near(EXPECT.before.shared, 0) && near(EXPECT.before.total, HAND.before.existing + HAND.before.demolished + HAND.before.repaired)
      && near(EXPECT.proposed.total, HAND.proposed.existing + HAND.proposed.new + HAND.proposed.repaired + HAND.proposed.shared) && near(EXPECT.proposed.perWall["Wall 3"], HAND.wall3Net) && near(EXPECT.proposed.perWall["Wall 4"], HAND.wall4Net),
      { clipping: EXPECT, hand: HAND });

    // ================= 1. start: nothing classified (self-walk: empty)
    await step("start", async () => {
      const rows = legendCounts(await legend(page));
      const { project } = await stored(page);
      const noneStored = [...project.walls, ...project.openings, ...project.slabs, ...project.roofs].every((e) => !e.lifecycle);
      figures.planPaintsBefore = await planPaints(page);
      check("start-unassigned-legend", rows.unassigned === 10 && rows.existing === 0 && rows.demolished === 0 && rows.new === 0 && rows.repaired === 0 && noneStored, { legend: rows, noLifecycleStored: noneStored });
      await page.locator(".alteration-panel summary").click();
      const counts = await panelCounts(page), prows = await panelRows(page);
      check("start-unassigned-panel", counts.unassigned === 10 && prows.length === 10 && prows.every((r) => r.status === "Unassigned" && r.ref === "No reference"), { counts, rows: prows.length });
      await shot("start-nothing-classified", ".architect-3d", { inRed: false });
      // Apply with nothing chosen: refused with a sentence, nothing stored.
      await page.locator(".alteration-table tbody tr").filter({ has: page.getByRole("button", { name: "Wall 1", exact: true }) }).getByRole("button", { name: "Wall 1", exact: true }).click();
      await page.getByRole("button", { name: "Apply work status" }).click();
      const alert = await page.locator(".alteration-error").innerText().catch(() => "");
      const after = await stored(page);
      check("start-apply-empty-refused", /Choose a work status and enter a survey or client brief reference\./.test(alert) && after.project.walls.every((w) => !w.lifecycle), alert);
      // The stage review with nothing classified: an empty review is refused, then a typed review is refused naming every unclassified element.
      await page.locator(".alteration-stage-preview summary").click();
      await page.getByRole("button", { name: "Review stage geometry" }).click();
      const emptyAlert = await page.locator(".alteration-stage-error").first().innerText().catch(() => "");
      await page.locator(".alteration-stage-content input[placeholder^='Document']").fill("Synthetic survey S-PH01 rev A");
      await page.locator(".alteration-stage-confirm input").check();
      await page.getByRole("button", { name: "Review stage geometry" }).click();
      await page.waitForTimeout(500);
      const blockers = await page.locator(".alteration-stage-blockers li").allInnerTexts();
      const volumeBlocked = await page.locator(".alteration-quantity-blockers").innerText().catch(() => "");
      check("start-stage-refused", /Enter a reference and confirm/.test(emptyAlert) && blockers.length === 10 && blockers.every((b) => /Unassigned lifecycle prevents a complete before\/proposed model/.test(b)) && /Volume comparison unavailable/.test(volumeBlocked),
        { emptyAlert, blockers: blockers.length, volumeBlocked: volumeBlocked.slice(0, 80) });
      await shot("start-stage-refused", ".alteration-stage-blockers", { inRed: false });
    });

    // ================= 2. classify every element with real clicks
    await step("assign", async () => {
      const row = (name) => page.locator(".alteration-table tbody tr").filter({ has: page.getByRole("button", { name, exact: true }) });
      for (const e of ELEMENTS) {
        await row(e.name).getByRole("button", { name: e.name, exact: true }).click();
        await page.getByLabel("Alteration work status").selectOption(e.status);
        await page.locator(".alteration-editor textarea").first().fill(e.ref);
        await page.getByRole("button", { name: "Apply work status" }).click();
        await page.waitForFunction(({ name, label }) => [...document.querySelectorAll(".alteration-table tbody tr")].some((tr) => tr.querySelector("button").textContent.trim() === name && tr.children[1].textContent.trim() === label), { name: e.name, label: LABEL[e.status] }, { timeout: 15000 });
        if (e.name === "Wall 4") {
          const r = SPEC.walls[3].repair;
          await page.getByLabel("Before-repair height (mm)").fill(String(r.height));
          await page.getByLabel("Before-repair reference (required)").fill(r.ref);
          await page.getByRole("button", { name: "Save before-repair height" }).click();
          await page.getByText(`Saved: ${r.height} mm; ${r.ref}`).waitFor({ timeout: 15000 });
        }
        if (e.name === "D02") {
          await page.getByLabel("Opening disposition", { exact: true }).selectOption("infill");
          await page.getByLabel("Opening disposition reference (required)").fill(SPEC.openings[2].infill);
          await page.getByRole("button", { name: "Save full infill" }).click();
          await page.getByText(`Saved infill: ${SPEC.openings[2].infill}`).waitFor({ timeout: 15000 });
        }
      }
      await waitStored(page, 12);
      const { project } = await stored(page);
      const lc = lifecycleOf(project);
      const expectedLc = Object.fromEntries(ELEMENTS.map((e) => [e.name, e.status]));
      const stOk = ELEMENTS.every((e) => lc[e.name].status === e.status && lc[e.name].reference === e.ref)
        && lc["Wall 4"].repair?.height === 2400 && lc["Wall 4"].repair?.reference === SPEC.walls[3].repair.ref
        && lc.D02.disposition?.kind === "infill" && lc.D02.disposition?.reference === SPEC.openings[2].infill && lc.D01.host === "Wall 3" && lc.D02.host === "Wall 5" && lc.W01.host === "Wall 1";
      check("assigned-stored-lifecycle", stOk, { stored: Object.fromEntries(Object.entries(lc).map(([k, v]) => [k, v.status])), expected: expectedLc, repair: lc["Wall 4"].repair, infill: lc.D02.disposition });
      figures.storedLifecycle = lc;
    });

    // ================= 2b. the page is left, (red runs) the break is written while no page is open, and the stored design is loaded again.
    // The design was built and classified with the unbroken application; the broken code is then asked to show and add up what was stored.
    await step("reload-point", async () => {
      await page.goto("about:blank");
      if (red) breakInfo = await applyBreak();
      // The browser's own cache must not decide which version of a module the page runs: it is switched off for this page (storage is kept).
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      // The dev server stamps each import of an edited module with the time it noticed the edit (?t=). A page loaded a moment after the
      // write can still be handed the older stamp, so the page is loaded until every edited file carries a stamp from this break.
      const watched = red ? [...new Set(VARIANTS[variant].map((k) => EDITS[k].file))] : [LA, LC, AQ, AS, SC];
      const moduleLoads = () => page.evaluate((files) => performance.getEntriesByType("resource").filter((r) => files.some((f) => r.name.includes(f))).map((r) => ({ file: r.name.slice(r.name.indexOf("/src/")).replace(/\?t=\d+/, "").slice(1), stamp: Number((r.name.match(/\?t=(\d+)/) ?? [])[1] ?? 0), transferSize: r.transferSize })), watched);
      const fresh = (loads) => !red || watched.every((f) => loads.some((m) => m.file === f && m.stamp >= breakInfo.startedAtMs && m.transferSize > 0));
      let loads = [], attempts = 0;
      for (;;) {
        attempts++;
        await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
        await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
        await reopenWorkspace();
        loads = await moduleLoads();
        if (fresh(loads) || attempts >= 5) break;
        await page.goto("about:blank");
        await page.waitForTimeout(2500);
      }
      figures.moduleLoads = { attempts, loads };
      if (red) check("break-modules-fetched-fresh", fresh(loads), { attempts, breakStartedAtMs: breakInfo.startedAtMs, loads });
      const { project } = await stored(page);
      const lc = lifecycleOf(project);
      check("stored-design-loaded-again", ELEMENTS.every((e) => lc[e.name].status === e.status && lc[e.name].reference === e.ref), { statuses: Object.fromEntries(Object.entries(lc).map(([k, v]) => [k, v.status])) });
      await page.locator(".alteration-panel summary").click();
    });

    await step("schedule", async () => {
      const counts = await panelCounts(page), prows = await panelRows(page);
      check("panel-counts", STATUSES.every((s) => counts[s] === EXPECT_COUNTS[s]), { panel: counts, expected: EXPECT_COUNTS });
      const rowsOk = ELEMENTS.every((e) => { const r = prows.find((x) => x.name === e.name); return r && r.kind === e.kind && r.status === LABEL[e.status] && r.ref === e.ref; }) && prows.length === 10;
      check("panel-rows", rowsOk, prows.map((r) => `${r.name}:${r.status}`).join(" "));
      const planBox = await page.locator("svg.architect-plan").boundingBox();
      await page.mouse.click(planBox.x + 6, planBox.y + planBox.height - 6);      // clears the selection: the editor closes and the whole table shows
      await page.waitForFunction((sel) => document.querySelector(sel)?.dataset.selected === "", canvasSel, { timeout: 10000 });
      // the element table scrolls inside a 320 px box: one capture at the top, the middle and the bottom shows all ten rows
      const scrollTable = (f) => page.locator(".alteration-table").evaluate((r, fr) => { r.scrollTop = Math.round((r.scrollHeight - r.clientHeight) * fr); r.scrollLeft = 0; }, f);
      for (const [label, f] of [["alteration-table-top", 0], ["alteration-table-middle", 0.5], ["alteration-table-bottom", 1]]) {
        await scrollTable(f);
        await shot(label, ".alteration-table", { inRed: label === "alteration-table-top", block: "center" });
      }
      await scrollTable(0);
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download alteration CSV" }).click()]);
      const text = readFileSync(await download.path(), "utf8"), rows = csvParse(text), head = rows[0], body = rows.slice(1);
      const ix = Object.fromEntries(head.map((h, i) => [h, i]));
      const byName = Object.fromEntries(body.map((r) => [r[ix.name], r]));
      const csvOk = body.length === 10 && ELEMENTS.every((e) => byName[e.name] && byName[e.name][ix.kind] === e.kind && byName[e.name][ix.status] === e.status && byName[e.name][ix.reference] === e.ref && byName[e.name][ix.draftOnly] === "true" && byName[e.name][ix.quoteEligible] === "false")
        && STATUSES.every((s) => body.filter((r) => r[ix.status] === s).length === EXPECT_COUNTS[s]);
      check("csv-rows", csvOk, { rows: body.length, statuses: Object.fromEntries(STATUSES.map((s) => [s, body.filter((r) => r[ix.status] === s).length])) });
      figures.csvBytes = text.length;
    });

    // ================= 3. the 3D view
    // Limit, recorded as a check: the 2D plan does not paint by work status. Nothing on it changes colour once every element is classified.
    await step("plan-limit", async () => {
      const after = await planPaints(page);
      const lifecycle = ["rgb(59, 111, 145)", "rgb(181, 76, 72)", "rgb(40, 122, 98)", "rgb(166, 109, 23)"];
      check("limit-2d-plan-does-not-paint-by-status", JSON.stringify(after) === JSON.stringify(figures.planPaintsBefore) && lifecycle.every((c) => !after.includes(c)), { paintsBefore: figures.planPaintsBefore.length, paintsAfter: after.length, paints: after });
    });

    await step("three-d", async () => {
      const plan = page.locator("svg.architect-plan"), box = await plan.boundingBox();
      await page.mouse.click(box.x + 6, box.y + box.height - 6);          // empty plan corner: clears the selection so no element wears the selection colour
      await page.waitForFunction((sel) => document.querySelector(sel)?.dataset.selected === "", canvasSel, { timeout: 10000 });
      const canvas = page.locator(canvasSel);
      const attrs = await canvas.evaluate((c) => ({ colours: c.dataset.lifecycleColors, selected: c.dataset.selected }));
      const rowsOn = await legend(page);
      check("legend-counts-roof-on", STATUSES.every((s) => legendCounts(rowsOn)[s] === EXPECT_COUNTS[s]) && attrs.colours === "on" && attrs.selected === "", { legend: legendCounts(rowsOn), expected: EXPECT_COUNTS, attrs });
      const rgb = (css) => css.match(/\d+/g).slice(0, 3).map(Number);
      const cols = rowsOn.map((r) => rgb(r.color));
      let minDist = Infinity;
      for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) minDist = Math.min(minDist, Math.hypot(...cols[i].map((v, k) => v - cols[j][k])));
      check("legend-swatches-distinct", rowsOn.length === 5 && new Set(rowsOn.map((r) => r.color)).size === 5 && minDist >= 40, { colours: rowsOn.map((r) => `${r.label} ${r.color}`), minPairwiseDistance: Math.round(minDist) });
      // Roof hidden: counts follow the roof, and the four assigned colours can be seen on the walls, floor and doors without the roof covering them.
      await page.getByLabel("Roof", { exact: true }).uncheck();
      await page.waitForFunction(() => document.querySelector('[data-testid="architect-lifecycle-legend"]') && [...document.querySelectorAll('[data-testid="architect-lifecycle-legend"] li')].some((li) => li.children[1].textContent.trim() === "New" && li.querySelector("b").textContent === "2"), null, { timeout: 15000 }).catch(() => {});
      const rowsOff = await legend(page);
      check("legend-counts-roof-off", STATUSES.every((s) => legendCounts(rowsOff)[s] === EXPECT_COUNTS_ROOF_HIDDEN[s]), { legend: legendCounts(rowsOff), expected: EXPECT_COUNTS_ROOF_HIDDEN });
      await page.waitForTimeout(900);
      const all = await hues(page);
      figures.hueAll = all.counts; figures.canvas = { w: all.w, h: all.h };
      const MIN = 0.01;   // a family must cover at least 1 percent of the canvas (the weakest family measures 2.5 percent)
      for (const [id, key] of [["hue-existing-present", "blue"], ["hue-demolished-present", "red"], ["hue-new-present", "green"], ["hue-repaired-present", "amber"]])
        check(id, frac(all, key) >= MIN, { family: key, pixels: all.counts[key], fraction: Math.round(frac(all, key) * 1e5) / 1e5, minimum: MIN });
      await shot("3d-four-statuses-roof-hidden", ".architect-3d", { inRed: true, element: true });
      const ids = JSON.parse(await canvas.evaluate((c) => c.dataset.visibleObjectIds));
      const { project } = await stored(page);
      const idsByStatus = (pred) => { const m = new Map(); for (const e of [...project.walls.map((x) => [x.id, x.name]), ...project.openings.map((x) => [x.id, x.tag]), ...project.slabs.map((x) => [x.id, x.name]), ...project.roofs.map((x) => [x.id, x.name])]) m.set(e[0], e[1]); return [...m].filter(([, n]) => pred(ELEMENTS.find((x) => x.name === n))).map(([id]) => id).sort(); };
      // hide the proposed stage: new elements leave the model, nothing else does
      const phase = (k) => page.locator(`[data-visibility-group="phase"] [data-visibility-facet="phase:${k}"]`);
      await phase("proposed").click();
      await page.waitForFunction(({ sel, n }) => JSON.parse(document.querySelector(sel).dataset.visibleObjectIds).length < n, { sel: canvasSel, n: ids.length }, { timeout: 15000 });
      await page.waitForTimeout(900);
      const idsNoProposed = JSON.parse(await canvas.evaluate((c) => c.dataset.visibleObjectIds));
      const expectNoProposed = idsByStatus((e) => e.status !== "new" && e.kind !== "roof").concat([]).sort();
      check("phase-hide-proposed-ids", JSON.stringify(idsNoProposed) === JSON.stringify(expectNoProposed), { shown: idsNoProposed.length, expected: expectNoProposed.length });
      const noProposed = await hues(page);
      check("hue-new-gone-when-proposed-hidden", frac(all, "green") >= MIN && frac(noProposed, "green") < 0.15 * frac(all, "green") && ["red", "blue", "amber"].every((k) => noProposed.counts[k] >= 0.6 * all.counts[k]),
        { all: all.counts, hideProposed: noProposed.counts });
      await shot("3d-proposed-hidden", ".architect-3d", { inRed: true, element: true });
      await shot("3d-proposed-hidden-filter", '[data-testid="architect-model-visibility"]', { inRed: false, element: true });
      await phase("proposed").click();
      await page.waitForFunction(({ sel, n }) => JSON.parse(document.querySelector(sel).dataset.visibleObjectIds).length === n, { sel: canvasSel, n: ids.length }, { timeout: 15000 });
      // hide the before stage: the demolished elements leave the model, nothing else does
      await phase("before").click();
      await page.waitForFunction(({ sel, n }) => JSON.parse(document.querySelector(sel).dataset.visibleObjectIds).length < n, { sel: canvasSel, n: ids.length }, { timeout: 15000 });
      await page.waitForTimeout(900);
      const idsNoBefore = JSON.parse(await canvas.evaluate((c) => c.dataset.visibleObjectIds));
      const expectNoBefore = idsByStatus((e) => e.status !== "demolished" && e.kind !== "roof").sort();
      check("phase-hide-before-ids", JSON.stringify(idsNoBefore) === JSON.stringify(expectNoBefore), { shown: idsNoBefore.length, expected: expectNoBefore.length });
      const noBefore = await hues(page);
      check("hue-demolished-gone-when-before-hidden", frac(all, "red") >= MIN && frac(noBefore, "red") < 0.15 * frac(all, "red") && ["green", "blue", "amber"].every((k) => noBefore.counts[k] >= 0.6 * all.counts[k]),
        { all: all.counts, hideBefore: noBefore.counts });
      await shot("3d-before-hidden", ".architect-3d", { inRed: true, element: true });
      await shot("3d-before-hidden-filter", '[data-testid="architect-model-visibility"]', { inRed: false, element: true });
      await phase("before").click();
      await page.waitForFunction(({ sel, n }) => JSON.parse(document.querySelector(sel).dataset.visibleObjectIds).length === n, { sel: canvasSel, n: ids.length }, { timeout: 15000 });
      // colours off: the source materials come back, so none of the four colour families stays
      await page.getByTestId("architect-lifecycle-legend").getByRole("button").click();
      await page.waitForFunction((sel) => document.querySelector(sel).dataset.lifecycleColors === "off", canvasSel, { timeout: 10000 });
      await page.waitForTimeout(900);
      const off = await hues(page);
      check("colors-off-removes-all-four-hues", ["red", "amber", "green", "blue"].every((k) => frac(all, k) >= MIN && off.counts[k] < 0.25 * all.counts[k]), { on: all.counts, off: off.counts });
      await page.getByTestId("architect-lifecycle-legend").getByRole("button").click();
      await page.waitForFunction((sel) => document.querySelector(sel).dataset.lifecycleColors === "on", canvasSel, { timeout: 10000 });
      await page.getByLabel("Roof", { exact: true }).check();
      await page.waitForTimeout(1500);
      const roofOn = await hues(page);
      figures.hueRoofOn = roofOn.counts;
      // the roof is New: with it shown the green family grows to cover the roof, far beyond what the walls and door gave
      check("hue-roof-new-shown-green", roofOn.counts.green >= 2 * all.counts.green && frac(roofOn, "green") >= 0.1, { roofHidden: all.counts, roofShown: roofOn.counts });
      await shot("3d-roof-on-legend", ".architect-3d", { inRed: false, element: true });
    });

    // ================= 4. before / proposed preview, quantities and schedules
    const review = async (reference) => {
      const details = page.locator("details.alteration-stage-preview");
      if (!(await details.evaluate((d) => d.open))) await page.locator(".alteration-stage-preview summary").click();
      await page.locator(".alteration-stage-content input[placeholder^='Document']").fill(reference);
      const box = page.locator(".alteration-stage-confirm input");
      if (!(await box.isChecked())) await box.check();
      await page.getByRole("button", { name: "Review stage geometry" }).click();
      await page.getByRole("tab", { name: /^Wall breakdown/ }).waitFor({ timeout: 15000 });
    };
    const readBreakdown = async () => {
      const head = await page.locator("dl.alteration-volume-values > div").evaluateAll((ds) => Object.fromEntries(ds.map((d) => [d.querySelector("dt").textContent.trim(), d.querySelector("dd").textContent.trim()])));
      const rows = await page.locator('table[aria-label="Lifecycle volume breakdown"] tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
      const num = (t) => (/^—$|^-$/.test(t) ? null : Number(t.replace(/[^\d.\-]/g, "")));
      const get = (label) => { const r = rows.find((x) => x[0].startsWith(label)); return r ? { before: num(r[1]), proposed: num(r[2]) } : null; };
      return { before: num(head.Before), proposed: num(head.Proposed), delta: num(head["Change (proposed − before)"]), existing: get("Existing"), demolished: get("Demolished"), new: get("New"), repaired: get("Repaired"), shared: get("Shared"), rowCount: rows.length,
        notice: (await page.locator(".alteration-shared-notice").innerText().catch(() => "")).trim() };
    };
    const compareBreakdown = (b) => ({
      headline: near(b.before, EXPECT.before.total) && near(b.proposed, EXPECT.proposed.total) && near(b.delta, EXPECT.proposed.total - EXPECT.before.total, 2e-6),
      existing: !!b.existing && near(b.existing.before, EXPECT.before.existing) && near(b.existing.proposed, EXPECT.proposed.existing),
      demolished: !!b.demolished && near(b.demolished.before, EXPECT.before.demolished) && b.demolished.proposed === null,
      new: !!b.new && b.new.before === null && near(b.new.proposed, EXPECT.proposed.new),
      repaired: !!b.repaired && near(b.repaired.before, EXPECT.before.repaired) && near(b.repaired.proposed, EXPECT.proposed.repaired),
      shared: !!b.shared && near(b.shared.before, EXPECT.before.shared) && near(b.shared.proposed, EXPECT.proposed.shared) && /Notice: Shared junction volume between distinct lifecycle classifications/.test(b.notice),
      sum: !!b.existing && !!b.shared && near((b.existing.before ?? 0) + (b.demolished?.before ?? 0) + (b.repaired.before ?? 0) + (b.shared.before ?? 0), b.before, 6e-6)
        && near((b.existing.proposed ?? 0) + (b.new?.proposed ?? 0) + (b.repaired.proposed ?? 0) + (b.shared.proposed ?? 0), b.proposed, 6e-6),
    });
    const recordBreakdown = (b, prefix = "") => {
      const c = compareBreakdown(b);
      check(prefix + "breakdown-headline", c.headline, { page: [b.before, b.proposed, b.delta], expected: [fmt(EXPECT.before.total), fmt(EXPECT.proposed.total), fmt(EXPECT.proposed.total - EXPECT.before.total)] });
      check(prefix + "breakdown-existing", c.existing, { page: b.existing, expected: { before: fmt(EXPECT.before.existing), proposed: fmt(EXPECT.proposed.existing) } });
      check(prefix + "breakdown-demolished", c.demolished, { page: b.demolished, expected: { before: fmt(EXPECT.before.demolished), proposed: "none" } });
      check(prefix + "breakdown-new", c.new, { page: b.new, expected: { before: "none", proposed: fmt(EXPECT.proposed.new) } });
      check(prefix + "breakdown-repaired", c.repaired, { page: b.repaired, expected: { before: fmt(EXPECT.before.repaired), proposed: fmt(EXPECT.proposed.repaired) } });
      check(prefix + "breakdown-shared", c.shared, { page: b.shared, expected: { before: 0, proposed: fmt(EXPECT.proposed.shared) }, notice: b.notice.slice(0, 80) });
      check(prefix + "breakdown-parts-sum-to-total", c.sum, { page: b });
    };
    await step("quantities", async () => {
      await review("Synthetic survey S-PH01 rev A");
      const b = await readBreakdown();
      figures.breakdown = b;
      recordBreakdown(b);
      await shot("stage-wall-breakdown", ".alteration-stage-quantities", { inRed: true });
      // the stage drawings and what each stage leaves out
      const note = async () => (await page.locator(".alteration-stage-content p.alteration-stage-note").allInnerTexts()).join(" | ");
      const stageDrawn = async (label) => (await page.locator(`svg.alteration-stage-drawing[aria-label="${label} alteration plan"]`).count()) === 1;
      const excluded = async () => Number(((await note()).match(/(\d+) elements excluded from this stage/) ?? [])[1]);
      const exBefore = await excluded(), drawnBefore = await stageDrawn("Before");
      await page.locator('select[aria-label="Alteration preview stage"]').selectOption("proposed");
      await page.waitForTimeout(400);
      const exProposed = await excluded(), drawnProposed = await stageDrawn("Proposed");
      check("stage-excluded-counts", exBefore === EXCLUDED.before && exProposed === EXCLUDED.proposed && drawnBefore && drawnProposed, { before: exBefore, proposed: exProposed, expected: EXCLUDED, drawn: [drawnBefore, drawnProposed] });
      await page.locator('select[aria-label="Alteration preview stage"]').selectOption("before");
      await page.waitForTimeout(300);
      await shot("stage-before-drawing", "svg.alteration-stage-drawing", { inRed: false });
      await page.locator('select[aria-label="Alteration preview stage"]').selectOption("proposed");
      await page.waitForTimeout(300);
      await shot("stage-proposed-drawing", "svg.alteration-stage-drawing", { inRed: false });
      // schedules
      const tab = async (name) => { await page.getByRole("tab", { name: new RegExp("^" + name) }).click(); await page.waitForTimeout(250); return (await page.locator(".alteration-schedule-view").innerText()).replace(/\s+/g, " "); };
      const tabLabel = async (name) => (await page.getByRole("tab", { name: new RegExp("^" + name) }).innerText()).trim();
      const m3 = (t, label) => Number(((t.match(new RegExp(label + " ([\\d.]+) m³")) ?? [])[1]));
      const rowNames = (t, names) => names.every((n) => t.includes(n));
      // stage openings (proposed is selected now)
      const openProposed = await tab("Stage openings");
      await page.locator('select[aria-label="Alteration preview stage"]').selectOption("before"); await page.waitForTimeout(300);
      const openBefore = await tab("Stage openings");
      const pick = (t) => [...t.matchAll(/\b(D01|D02|W01) (?:door|window) Ground Wall \d [\d× ]+mm \d+ mm [a-z]+ \/ [a-z]+ (new|existing|demolished) /g)].map((m) => `${m[1]}:${m[2]}`).sort();
      check("stage-openings-schedule", JSON.stringify(pick(openBefore)) === JSON.stringify(["D02:demolished", "W01:existing"]) && JSON.stringify(pick(openProposed)) === JSON.stringify(["D01:new", "W01:existing"]) && /Total openings 2 Doors 1 Windows 1 Retained voids 0/.test(openBefore) && /Total openings 2 Doors 1 Windows 1 Retained voids 0/.test(openProposed),
        { before: pick(openBefore), proposed: pick(openProposed) });
      await shot("stage-openings-before", ".alteration-stage-quantities", { inRed: false });
      const demo = await tab("Demolition");
      const demoLabel = await tabLabel("Demolition");
      check("demolition-schedule", /Demolition \(2\)/.test(demoLabel) && rowNames(demo, ["Wall 2 wall Ground", "D02 (door) opening Ground", "demolish-wall", "infill (host layers span opening)"]) && near(m3(demo, "Demolished solid volume"), Number(DEMO.totalVol.toFixed(3)), 5e-4)
        && near(Number((demo.match(/Demolished net area ([\d.]+) m/) ?? [])[1]), Number(DEMO.totalArea.toFixed(2)), 5e-3) && /2\.592 m³/.test(demo) && /0\.164 m³/.test(demo) && !/Wall 3 wall/.test(demo),
        { label: demoLabel, volume: m3(demo, "Demolished solid volume"), expected: DEMO.totalVol, areaExpected: DEMO.totalArea });
      await shot("demolition-schedule", ".alteration-stage-quantities", { inRed: true });
      const salv = await tab("Salvage");
      check("salvage-schedule", /Salvage & disposal \(2\)/.test(await tabLabel("Salvage")) && near(m3(salv, "Net demolished volume"), Number(DEMO.netSalvage.toFixed(3)), 5e-4) && rowNames(salv, ["Wall 2 / Brickwork", "D02 (door) / D02 (door)"]), { volume: m3(salv, "Net demolished volume"), expected: DEMO.netSalvage });
      const rep = await tab("Repair");
      check("repair-schedule", /Repair \(2\)/.test(await tabLabel("Repair")) && near(m3(rep, "Total repair volume"), Number(REPAIR_DELTA.toFixed(3)), 5e-4)
        && /Wall 4 wall Ground L: 6\.000m, H: 2\.400m, T: 160mm L: 6\.000m, H: 2\.700m, T: 160mm 0\.288 m³/.test(rep) && /Ground slab slab Ground/.test(rep) && !/Wall 2 wall/.test(rep) && !/Wall 3 wall/.test(rep),
        { volume: m3(rep, "Total repair volume"), expected: REPAIR_DELTA });
      const mat = await tab("Materials");
      const matRows = [...mat.matchAll(/(Brickwork|Main roof Covering) (Wall \d|Main roof) (new|repaired) ([\d.]+) m²/g)].map((m) => `${m[2]}:${m[3]}`).sort();
      const wallVol = (n) => Number((mat.match(new RegExp("Brickwork " + n + " \\w+ [\\d.]+ m² \\d+% [\\d.]+ m² ([\\d.]+) m³")) ?? [])[1]);
      check("materials-schedule", JSON.stringify(matRows) === JSON.stringify(["Main roof:new", "Wall 3:new", "Wall 4:repaired"]) && !/Wall 2/.test(mat) && !/Wall 1/.test(mat) && !/Wall 5/.test(mat)
        && near(wallVol("Wall 3"), Number(HAND.wall3Net.toFixed(3)), 5e-4) && near(wallVol("Wall 4"), Number(HAND.wall4Net.toFixed(3)), 5e-4) && near(m3(mat, "Total net volume"), Number((HAND.wall3Net + HAND.wall4Net).toFixed(3)), 5e-4) && /Materials & sync \(3\)/.test(await tabLabel("Materials")),
        { rows: matRows, wall3: wallVol("Wall 3"), wall4: wallVol("Wall 4"), total: m3(mat, "Total net volume"), expected: [HAND.wall3Net, HAND.wall4Net] });
      await page.getByRole("tab", { name: /^Wall breakdown/ }).click();
    });

    // ================= 5. self-walk: duplicate, huge
    await step("self-walk", async () => {
      const row = (name) => page.locator(".alteration-table tbody tr").filter({ has: page.getByRole("button", { name, exact: true }) });
      const beforeCounts = await panelCounts(page), beforeStored = lifecycleOf((await stored(page)).project);
      // duplicate: the same status and reference applied again to Main roof changes nothing and counts it once
      const roof = ELEMENTS.find((e) => e.name === "Main roof");
      await row("Main roof").getByRole("button", { name: "Main roof", exact: true }).click();
      await page.getByLabel("Alteration work status").selectOption(roof.status);
      await page.locator(".alteration-editor textarea").first().fill(roof.ref);
      await page.getByRole("button", { name: "Apply work status" }).click();
      await page.waitForTimeout(600);
      const afterCounts = await panelCounts(page), afterStored = lifecycleOf((await stored(page)).project);
      check("self-duplicate-reapply", JSON.stringify(afterCounts) === JSON.stringify(beforeCounts) && JSON.stringify(afterStored) === JSON.stringify(beforeStored) && (await panelRows(page)).filter((r) => r.name === "Main roof").length === 1, { before: beforeCounts, after: afterCounts });
      // huge: a 500 character reference is kept whole; one more character cannot be typed
      const long500 = "Synthetic reference " + "0123456789".repeat(48).slice(0, 480);
      await row("Main roof").getByRole("button", { name: "Main roof", exact: true }).click();
      const ta = page.locator(".alteration-editor textarea").first();
      await ta.fill(long500);
      await ta.press("End"); await page.keyboard.type("Z");
      const typedLength = await ta.evaluate((t) => t.value.length);
      await page.getByRole("button", { name: "Apply work status" }).click();
      await page.waitForTimeout(600);
      const storedRoof = lifecycleOf((await stored(page)).project)["Main roof"];
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check("self-huge-reference", long500.length === 500 && typedLength === 500 && storedRoof.reference === long500 && storedRoof.status === "new" && overflow <= 1, { typedLength, storedLength: storedRoof.reference?.length, horizontalOverflowPx: overflow });
      await shot("self-walk-long-reference", ".alteration-panel", { inRed: false });
      // put the short reference back so the reload step compares the same design
      await row("Main roof").getByRole("button", { name: "Main roof", exact: true }).click();
      await page.locator(".alteration-editor textarea").first().fill(roof.ref);
      await page.getByRole("button", { name: "Apply work status" }).click();
      await page.waitForTimeout(600);
      figures.restoredRoof = lifecycleOf((await stored(page)).project)["Main roof"].reference === roof.ref;
    });

    // ================= 6. reload keeps the statuses; the stage review has to be made again
    await step("reload", async () => {
      await waitStored(page, 12);
      const beforeStored = lifecycleOf((await stored(page)).project);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await reopenWorkspace();
      const afterStored = lifecycleOf((await stored(page)).project);
      check("reload-stored-unchanged", JSON.stringify(afterStored) === JSON.stringify(beforeStored) && ELEMENTS.every((e) => afterStored[e.name].status === e.status && afterStored[e.name].reference === e.ref), { statuses: Object.fromEntries(Object.entries(afterStored).map(([k, v]) => [k, v.status])) });
      if (!(await page.locator("details.alteration-panel").evaluate((d) => d.open))) await page.locator(".alteration-panel summary").click();
      const counts = await panelCounts(page), rows = await panelRows(page);
      check("reload-panel-counts", STATUSES.every((s) => counts[s] === EXPECT_COUNTS[s]) && ELEMENTS.every((e) => rows.find((r) => r.name === e.name)?.status === LABEL[e.status]), counts);
      const lg = legendCounts(await legend(page));
      check("reload-legend-counts", STATUSES.every((s) => lg[s] === EXPECT_COUNTS[s]), lg);
      await shot("after-reload-panel-and-legend", ".architect-3d", { inRed: false });
      // the review is session-only: open the preview and the figures are not there until it is made again
      await page.locator(".alteration-stage-preview summary").click();
      const blocked = await page.locator(".alteration-quantity-blockers").innerText().catch(() => "");
      check("reload-review-required", /Volume comparison unavailable/.test(blocked) && /Review a referenced geometry basis/.test(blocked) && (await page.locator('table[aria-label="Lifecycle volume breakdown"]').count()) === 0, blocked.slice(0, 160));
      await review("Synthetic survey S-PH01 rev A after reload");
      const b = await readBreakdown(), c = compareBreakdown(b);
      check("reload-figures-same", Object.values(c).every(Boolean) && JSON.stringify(b.existing) === JSON.stringify(figures.breakdown.existing) && JSON.stringify(b.demolished) === JSON.stringify(figures.breakdown.demolished) && JSON.stringify(b.new) === JSON.stringify(figures.breakdown.new) && JSON.stringify(b.repaired) === JSON.stringify(figures.breakdown.repaired), { before: b.before, proposed: b.proposed, delta: b.delta });
      // a second press of Review does not change anything
      await page.getByRole("button", { name: "Review stage geometry" }).click();
      await page.waitForTimeout(300);
      const again = await readBreakdown();
      check("self-duplicate-review", JSON.stringify(again) === JSON.stringify(b), { again: [again.before, again.proposed] });
      await shot("after-reload-breakdown", ".alteration-stage-quantities", { inRed: false });
    });
  } catch (e) {
    check("journey-aborted", false, e instanceof Error ? e.stack ?? e.message : String(e));
  }
  check("no-browser-errors", errors.length === 0, errors);
  await context.close();
  const failing = checks.filter((c) => !c.ok).map((c) => c.id).sort();
  return { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, passed: checks.filter((c) => c.ok).length, total: checks.length, failing, figures, browserErrors: errors.map(clean), break: breakInfo };
}

// ---------------------------------------------------------------- break / restore
// The dev server rewrites imports of an edited module with a ?t= stamp and appends an inline source map, so served text is compared without them.
const norm = (t) => t.replace(/\?t=\d+/g, "").replace(/\/\/# sourceMappingURL=.*/g, "");
async function served(file) { const r = await fetch(baseUrl + file, { cache: "no-store" }); return norm(await r.text()); }
let brokenState = null;       // what is currently written to src, so it is restored whatever happens
const firstDiff = (a, b) => { const x = a.split(String.fromCharCode(10)), y = b.split(String.fromCharCode(10)); for (let k = 0; k < Math.max(x.length, y.length); k++) if (x[k] !== y[k]) return { served: clean(x[k] ?? ""), nowServed: clean(y[k] ?? "") }; return null; };
async function applyBreak() {
  const applied = [];
  brokenState = applied;
  const startedAtMs = Date.now();
  for (const key of VARIANTS[variant]) {
    const e = EDITS[key], path = join(repoRoot, e.file);
    let rec = applied.find((a) => a.file === e.file);
    if (!rec) { rec = { file: e.file, path, original: readFileSync(path), originalSha256: null, servedBefore: await served(e.file) }; rec.originalSha256 = sha(rec.original); applied.push(rec); }
    const text = readFileSync(path, "utf8");
    if (text.split(e.from).length !== 2) throw Error(`break ${key}: expected exactly one occurrence in ${e.file}`);
    writeFileSync(path, text.replace(e.from, () => e.to));
  }
  // A break is shown to be live when the served module is no longer the module served before it.
  for (const rec of applied) {
    let ok = false;
    for (let k = 0; k < 60 && !ok; k++) { ok = (await served(rec.file)) !== rec.servedBefore; if (!ok) await new Promise((r) => setTimeout(r, 500)); }
    if (!ok) throw Error(`the dev server did not serve the break in ${rec.file}`);
    rec.servedBroken = await served(rec.file);
  }
  return { variant, startedAtMs, edits: VARIANTS[variant].map((k) => ({ key: k, file: EDITS[k].file, from: EDITS[k].from, to: EDITS[k].to })), diffStatWhileBroken: git(["diff", "--stat", "--", "src"]),
    servedChange: applied.map((r) => ({ file: r.file, ...firstDiff(r.servedBefore, r.servedBroken) })) };
}
async function restoreBreak(applied) {
  const out = [];
  for (const rec of applied) {
    writeFileSync(rec.path, rec.original);
    const sameBytes = sha(readFileSync(rec.path)) === rec.originalSha256;
    let gone = false;
    for (let k = 0; k < 60 && !gone; k++) { gone = (await served(rec.file)) === rec.servedBefore; if (!gone) await new Promise((r) => setTimeout(r, 500)); }
    out.push({ file: rec.file, sha256: rec.originalSha256, restoredSha256: sha(readFileSync(rec.path)), identical: sameBytes, servedRestored: gone });
  }
  return out;
}

// ---------------------------------------------------------------- run
let exitCode = 0;
const resultName = red ? `expect-red-${variant}.json` : "green.json";
const resultPath = join(here, onlyViewport ? resultName.replace(".json", `-${onlyViewport}.json`) : resultName);
if (red && !VARIANTS[variant]) { console.error("unknown variant " + variant); process.exit(2); }
if (evidence.source.changes !== "") { console.error("refusing to run: changes outside the package folder:\n" + evidence.source.changes); process.exit(2); }
if (git(["diff", "--stat", "--", "src"]) !== "") { console.error("refusing to run: src is not clean"); process.exit(2); }
let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of runViewports) {
    let run = null;
    try { run = await journey(browser, vp); }
    catch (e) { evidence.failure = clean(e instanceof Error ? e.stack ?? e.message : e); exitCode = 1; }
    finally {
      if (red && brokenState) { const state = brokenState; brokenState = null; const restore = await restoreBreak(state); if (run) run.restore = restore; else evidence.restoreAfterError = restore; }
    }
    if (run) evidence.runs.push(run);
  }
  evidence.browserErrors = evidence.runs.flatMap((r) => r.browserErrors.map((e) => `${r.name}: ${e}`));
} catch (e) {
  evidence.failure = clean(e instanceof Error ? e.stack ?? e.message : e); exitCode = 1;
} finally {
  await browser?.close();
  if (red && brokenState) { evidence.restoreAfterError = await restoreBreak(brokenState); brokenState = null; }
}
evidence.source.changesAfterRun = outsideChanges();
evidence.source.srcDiffAfterRun = git(["diff", "--stat", "--", "src"]);
if (red) {
  const want = expectedFailing(variant);
  evidence.expectedFailing = want;
  evidence.redCheck = evidence.runs.map((r) => ({ run: r.name, failing: r.failing, unexpectedFailures: r.failing.filter((id) => !want.includes(id)), missingFailures: want.filter((id) => !r.failing.includes(id)) }));
  const restores = [...evidence.runs.flatMap((r) => r.restore ?? []), ...(evidence.restoreAfterError ?? [])];
  const restoredOk = restores.length > 0 && restores.every((r) => r.identical && r.servedRestored) && evidence.runs.every((r) => !!r.break) && evidence.source.srcDiffAfterRun === "";
  const matched = evidence.redCheck.length === runViewports.length && evidence.redCheck.every((r) => r.unexpectedFailures.length === 0 && r.missingFailures.length === 0);
  // A break the stage resolver already masks must change nothing on the page: that is its own named outcome, not a red run.
  evidence.result = matched && restoredOk && !evidence.failure ? (want.length === 0 ? "MASKED-AS-PREDICTED-NO-CHECK-FAILED" : "EXPECTED-RED-CONFIRMED") : "EXPECTED-RED-NOT-CONFIRMED";
  if (evidence.result === "EXPECTED-RED-NOT-CONFIRMED") exitCode = 1;
} else {
  const pass = evidence.runs.length === runViewports.length && evidence.runs.every((r) => r.failing.length === 0) && !evidence.failure && evidence.source.changesAfterRun === "" && evidence.source.srcDiffAfterRun === "";
  evidence.result = pass ? "PASS" : "FAIL";
  if (!pass) exitCode = 1;
}
evidence.finishedAt = new Date().toISOString();
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
console.log(`${evidence.mode} ${variant}: ${evidence.result}; ` + evidence.runs.map((r) => `${r.name} ${r.passed}/${r.total}${r.failing.length ? " failing=" + r.failing.join(",") : ""}`).join("; "));
process.exit(exitCode);
