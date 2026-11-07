// PH-01 Element lifecycle status: existing, demolished, new and repaired elements stay visually and quantitatively distinct.
// Second journey (wk-ph01, 2026-11-06): the element KINDS and the stored-data cases the 2026-11-04 journey did not run.
//   node ph01-kinds.mjs <baseUrl> [green|--expect-red[=variant]] [--viewport=desktop|tablet]
// Built-in synthetic Courtyard studio demonstration, desktop 1280x800 and tablet 834x1112, real pointer events and typing.
//   A  floor and roof removed (demolished slab and roof), a window repaired, a door removed leaving its aperture
//   B  a new floor and a repaired roof (new slab, repaired roof, nothing demolished)
//   C  a second level, the floor copied to it (a copy starts unassigned), the copy demolished, per-level legends
//   D  the design backup and restore (independent read of the file), a tampered backup refused, a reload
// Every figure the page shows is compared with a figure this file computes itself from the design inputs below (nothing expected is read
// back from the app). A failed check is recorded and the journey goes on. --expect-red applies one named one-line break to application
// source after scenario A is classified, runs both sizes, requires exactly the checks tagged for that variant to fail, restores every file.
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
const PACKAGE_REL = "proof/growth/2026-11-06-ph01-lifecycle-kinds";
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8122/";
const redArg = process.argv.find((a) => a.startsWith("--expect-red"));
const red = !!redArg;
const variant = red ? (redArg.includes("=") ? redArg.split("=")[1] : "slab-colour") : "green";
const onlyViewport = (process.argv.find((a) => a.startsWith("--viewport=")) ?? "").slice(11);
const runViewports = onlyViewport ? viewports.filter((v) => v.name.startsWith(onlyViewport)) : viewports;
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x").replace(/→/g, "->").replace(/…/g, "...")
  .replace(/³/g, "3").replace(/²/g, "2").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\t\n\r -~]/g, "?");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch (e) { return "git-error: " + e.message; } };
const outsideChanges = () => git(["status", "--porcelain", "--", ".", ":(exclude)" + PACKAGE_REL]);

// ---------------------------------------------------------------- the design, written out here (inputs, not app outputs)
const LEVEL_H = 2700;
const RECT = [[0, 0], [9000, 0], [9000, 6000], [0, 6000]];
const SLAB = { name: "Ground slab", points: RECT, thickness: 150, material: "Concrete" };
const ROOF = { name: "Main roof", points: RECT, eaves: 450, pitch: 22.5 };
const BRICK = [{ t: 110, solid: true }, { t: 50, solid: false }];
const LINING = [{ t: 90, solid: true }];
const WALLS = [
  { name: "Wall 1", a: [0, 0], b: [9000, 0], layers: BRICK }, { name: "Wall 2", a: [9000, 0], b: [9000, 6000], layers: BRICK },
  { name: "Wall 3", a: [9000, 6000], b: [0, 6000], layers: BRICK }, { name: "Wall 4", a: [0, 6000], b: [0, 0], layers: BRICK },
  { name: "Wall 5", a: [6000, 0], b: [6000, 6000], layers: LINING },
];
const OPENINGS = [
  { tag: "W01", wall: "Wall 1", offset: 3000, width: 2400, height: 1400, sill: 1000 },
  { tag: "D01", wall: "Wall 3", offset: 4500, width: 1800, height: 2400, sill: 0 },
  { tag: "D02", wall: "Wall 5", offset: 3000, width: 870, height: 2100, sill: 0 },
];
// The three scenarios as status tables: [status, typed survey or brief reference]. Everything not named in a scenario keeps the table above it.
const REF = (s) => `Synthetic survey S-PH01K ${s}`;
const WALL_STATUS = Object.fromEntries(WALLS.map((w) => [w.name, ["existing", REF(w.name + " retained")]]));
const SCEN_A = { ...WALL_STATUS, D01: ["existing", REF("D01 retained")], W01: ["repaired", REF("W01 window repaired")], D02: ["demolished", REF("D02 door removed")],
  "Ground slab": ["demolished", REF("floor slab removed")], "Main roof": ["demolished", REF("roof removed")] };
const A_RETAIN_VOID = REF("D02 aperture retained");
const SCEN_B = { ...WALL_STATUS, D01: ["existing", REF("D01 retained")], W01: ["existing", REF("W01 retained")], D02: ["existing", REF("D02 retained")],
  "Ground slab": ["new", REF("new floor slab")], "Main roof": ["repaired", REF("roof recovered")] };
const COPY_NAME = "Ground slab 2", COPY_REF = REF("upper floor slab removed");
const KIND_OF = (name) => (WALLS.some((w) => w.name === name) ? "wall" : OPENINGS.some((o) => o.tag === name) ? "opening" : name === SLAB.name || name === COPY_NAME ? "slab" : "roof");
const STATUSES = ["unassigned", "existing", "demolished", "new", "repaired"];
const LABEL = { unassigned: "Unassigned", existing: "Existing", demolished: "Demolished", new: "New", repaired: "Repaired" };
const tally = (table, skip = () => false) => Object.fromEntries(STATUSES.map((s) => [s, Object.entries(table).filter(([n, v]) => !skip(n) && v[0] === s).length]));
const COUNTS_A = tally(SCEN_A), COUNTS_A_ROOF_OFF = tally(SCEN_A, (n) => n === "Main roof");
const COUNTS_B = tally(SCEN_B), COUNTS_B_ROOF_OFF = tally(SCEN_B, (n) => n === "Main roof");
const COUNTS_C_GROUND = COUNTS_B;
const COUNTS_C_LEVEL1_EMPTY = Object.fromEntries(STATUSES.map((s) => [s, 0]));
const COUNTS_C_LEVEL1_COPY_UNASSIGNED = { ...COUNTS_C_LEVEL1_EMPTY, unassigned: 1 };
const COUNTS_C_LEVEL1_DEMOLISHED = { ...COUNTS_C_LEVEL1_EMPTY, demolished: 1 };
const COUNTS_C_ALL = Object.fromEntries(STATUSES.map((s) => [s, COUNTS_B[s] + COUNTS_C_LEVEL1_DEMOLISHED[s]]));
const COUNTS_C_PANEL = COUNTS_C_ALL;

// ---------------------------------------------------------------- independent figures
const ringArea = (r) => { let s = 0; for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; s += x1 * y2 - x2 * y1; } return Math.abs(s) / 2; };
const SLAB_AREA_M2 = ringArea(SLAB.points) / 1e6;                                       // 54
const SLAB_VOL_M3 = SLAB_AREA_M2 * SLAB.thickness / 1000;                              // 8.1
// Roof: a hip roof, one pitch on every edge, eaves 450 on a 9000 x 6000 rectangle. Faces built in three dimensions from the ridge height and measured by cross product.
const ROOF_FACES_3D = (() => {
  const x0 = -ROOF.eaves, x1 = 9000 + ROOF.eaves, y0 = -ROOF.eaves, y1 = 6000 + ROOF.eaves, half = (y1 - y0) / 2, ym = (y0 + y1) / 2, z = half * Math.tan(ROOF.pitch * Math.PI / 180);
  return [
    [[x0, y0, 0], [x1, y0, 0], [x1 - half, ym, z], [x0 + half, ym, z]], [[x1, y1, 0], [x0, y1, 0], [x0 + half, ym, z], [x1 - half, ym, z]],
    [[x0, y1, 0], [x0, y0, 0], [x0 + half, ym, z]], [[x1, y0, 0], [x1, y1, 0], [x1 - half, ym, z]],
  ];
})();
const polyArea3D = (pts) => { let sx = 0, sy = 0, sz = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; sx += a[1] * b[2] - a[2] * b[1]; sy += a[2] * b[0] - a[0] * b[2]; sz += a[0] * b[1] - a[1] * b[0]; } return Math.hypot(sx, sy, sz) / 2; };
const ROOF_SLOPE_M2 = ROOF_FACES_3D.reduce((s, f) => s + polyArea3D(f), 0) / 1e6;
const ROOF_SLOPE_M2_SECOND = ((9000 + 2 * ROOF.eaves) * (6000 + 2 * ROOF.eaves) / 1e6) / Math.cos(ROOF.pitch * Math.PI / 180);   // plan area over cosine of the pitch
const D02 = OPENINGS[2];
const D02_AREA_M2 = D02.width * D02.height / 1e6, D02_VOL_M3 = D02.width * 90 * D02.height / 1e9;     // door through the 90 mm lining
// Wall solid volume: all five walls retained in every scenario (all existing), so Before and Proposed are the same and every opening cut stays.
const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const thick = (w) => w.layers.reduce((s, l) => s + l.t, 0);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const polyArea = (mp) => mp.reduce((s, poly) => s + ringArea(poly[0].slice(0, -1)) - poly.slice(1).reduce((a, h) => a + ringArea(h.slice(0, -1)), 0), 0);
const union = (...ps) => { const ne = ps.filter((p) => p.length); return ne.length ? clipping.union(ne[0], ...ne.slice(1)) : []; };
const diff = (a, b) => (!a.length ? [] : !b.length ? a : clipping.difference(a, b));
const closeRing = (r) => [...r, r[0]];
function layerPolygon(w, lo, hi) {
  const d = unit(w.a, w.b), n = [-d[1], d[0]];
  const corner = (at, off) => {
    const nbs = WALLS.filter((o) => o !== w && Math.abs(thick(o) - thick(w)) < 0.001 && (dist(o.a, at) < 0.001 || dist(o.b, at) < 0.001));
    if (nbs.length !== 1) return [at[0] + n[0] * off, at[1] + n[1] * off];
    const o = nbs[0], od = unit(o.a, o.b), on = [-od[1], od[0]];
    return [at[0] + (n[0] + on[0]) * off, at[1] + (n[1] + on[1]) * off];
  };
  return [[closeRing([corner(w.a, lo), corner(w.b, lo), corner(w.b, hi), corner(w.a, hi)])]];
}
function cutRect(w, o, lo, hi) {
  const d = unit(w.a, w.b), n = [-d[1], d[0]], s0 = o.offset - o.width / 2, s1 = o.offset + o.width / 2;
  const P = (s, off) => [w.a[0] + d[0] * s + n[0] * off, w.a[1] + d[1] * s + n[1] * off];
  return [[closeRing([P(s0, lo - 1), P(s1, lo - 1), P(s1, hi + 1), P(s0, hi + 1)])]];
}
function wallVolumeM3() {
  const zs = [...new Set([0, LEVEL_H, ...OPENINGS.flatMap((o) => [o.sill, o.sill + o.height])])].sort((a, b) => a - b);
  let total = 0;
  for (let i = 0; i + 1 < zs.length; i++) {
    const mid = (zs[i] + zs[i + 1]) / 2, parts = [];
    for (const w of WALLS) {
      let off = -thick(w) / 2;
      for (const l of w.layers) {
        if (l.solid) { let p = layerPolygon(w, off, off + l.t); for (const o of OPENINGS.filter((o) => o.wall === w.name && mid > o.sill && mid < o.sill + o.height)) p = diff(p, cutRect(w, o, off, off + l.t)); parts.push(p); }
        off += l.t;
      }
    }
    total += polyArea(union(...parts)) * (zs[i + 1] - zs[i]) / 1e9;
  }
  return total;
}
const WALL_TOTAL_M3 = wallVolumeM3();
// The same figure by hand: the brick ring (each side a trapezoid, mitred at both ends) less the window and the front door, the lining wall less its door, less the two 90 x 30 overlaps of lining and brick.
const WALL_TOTAL_HAND_M3 = ((2 * (9050 * 110 + 6050 * 110)) * 2700 - 2400 * 110 * 1400 - 1800 * 110 * 2400 + 90 * 6000 * 2700 - 870 * 90 * 2100 - 2 * 90 * 30 * 2700) / 1e9;
const DEMO_A = { volume: SLAB_VOL_M3 + D02_VOL_M3, area: SLAB_AREA_M2 + ROOF_SLOPE_M2 + D02_AREA_M2 };
const DEMO_C = { volume: SLAB_VOL_M3, area: SLAB_AREA_M2 };
const EXCLUDED = { A: { before: 0, proposed: 2 }, B: { before: 1, proposed: 0 }, C: { before: 1, proposed: 1 } };   // new elements leave Before; demolished leave Proposed (a demolished opening kept as a void stays)
const EVIDENCE_FIGURES = { slabAreaM2: SLAB_AREA_M2, slabVolM3: SLAB_VOL_M3, roofSlopeM2: ROOF_SLOPE_M2, roofSlopeM2Second: ROOF_SLOPE_M2_SECOND, d02AreaM2: D02_AREA_M2, d02VolM3: D02_VOL_M3,
  wallTotalM3: WALL_TOTAL_M3, wallTotalHandM3: WALL_TOTAL_HAND_M3, demoA: DEMO_A, demoC: DEMO_C, excluded: EXCLUDED };
if (process.argv.includes("--figures")) { console.log(JSON.stringify(EVIDENCE_FIGURES, null, 1)); process.exit(0); }

// ---------------------------------------------------------------- deliberate breaks (expected-red), one named one-line variant each
const A3D = "src/studio/architect/Architect3D.tsx", LA = "src/studio/architect/lifecycleAppearance.ts", SC = "src/studio/architect/alterationSchedules.ts",
  AS = "src/studio/architect/alterationStage.ts", TR = "src/studio/architect/transforms.ts", WS = "src/studio/architect/ArchitectWorkspace.tsx", MD = "src/studio/architect/model.ts";
const EDITS = {
  "slab-colour": { file: A3D, from: "appearance.metalness, slab.lifecycle?.status));", to: "appearance.metalness, undefined));" },
  "roof-colour": { file: A3D, from: 'mesh(g, r.id, "#677175", 1, 0.7, 0, r.lifecycle?.status).userData.kind = ROOF_KIND;', to: 'mesh(g, r.id, "#677175", 1, 0.7, 0, undefined).userData.kind = ROOF_KIND;' },
  "legend-slab": { file: LA, from: "for (const slab of project.slabs) if (inView(slab.levelId)) add(slab.lifecycle?.status);", to: "for (const slab of project.slabs) if (inView(slab.levelId)) add(undefined);" },
  "legend-level": { file: LA, from: "const inView = (elementLevelId: string) => levelId === \"all\" || elementLevelId === levelId;", to: "const inView = (elementLevelId: string) => true;" },
  "demolition-slab": { file: SC, from: 'const demolishedSlabs = p.slabs.filter((s) => s.lifecycle?.status === "demolished");', to: 'const demolishedSlabs = p.slabs.filter((s) => s.lifecycle?.status === "new");' },
  "demolition-roof": { file: SC, from: 'const demolishedRoofs = p.roofs.filter((r) => r.lifecycle?.status === "demolished");', to: 'const demolishedRoofs = p.roofs.filter((r) => r.lifecycle?.status === "repaired");' },
  "materials-slab": { file: SC, from: 'for (const s of p.slabs.filter((s) => s.lifecycle?.status === "new")) {', to: 'for (const s of p.slabs.filter((s) => s.lifecycle?.status === "repaired")) {' },
  "repair-other": { file: SC, from: 'for (const el of elements.filter((e) => e.lifecycle?.status === "repaired")) {', to: 'for (const el of elements.filter((e) => e.lifecycle?.status === "new")) {' },
  "stage-slab": { file: AS, from: "p.slabs = p.slabs.filter(present);", to: "p.slabs = p.slabs;" },
  "copy-keeps-status": { file: TR, from: "    delete item.lifecycle;", to: "    void item.lifecycle;" },
  "repair-level-general": { file: SC, from: 'const levelId = "levelId" in el ? el.levelId : (p.walls.find((w) => w.id === el.wallId)?.levelId ?? "");', to: 'const levelId = "levelId" in el ? el.levelId : "";' },
  "copy-note-wording": { file: TR, from: 'notes.add("Copies start unassigned: an existing, demolished, new or repaired status is not copied.");', to: 'notes.add("Copies start as new work: an existing, demolished or repaired status is not copied.");' },
  "backup-drops-lifecycle": { file: WS, from: 'onClick={() => download(JSON.stringify(p, null, 2), "architect-design-backup.json")}', to: 'onClick={() => download(JSON.stringify(p, (k, v) => (k === "lifecycle" ? undefined : v), 2), "architect-design-backup.json")}' },
  "restore-reference": { file: MD, from: "  reference: z.string().trim().min(1).max(500),\n}).strict().optional();", to: "  reference: z.string().trim().max(500),\n}).strict().optional();" },
};
const VARIANTS = Object.fromEntries(Object.keys(EDITS).map((k) => [k, [k]]));
// Which checks each variant must turn red (and no others). A check absent from the map must pass in every variant.
const TAGS = {
  "a-hue-floor-red-roof-off": ["slab-colour"], "b-hue-floor-green-roof-off": ["slab-colour"], "c-hue-level1-floor-red": ["slab-colour"],
  "a-hue-roof-red-roof-on": ["roof-colour"], "b-hue-roof-amber-roof-on": ["roof-colour"],
  "a-legend-roof-on": ["legend-slab"], "a-legend-roof-off": ["legend-slab"], "a-undo-restores-slab": ["legend-slab"], "b-legend-roof-on": ["legend-slab"], "b-legend-roof-off": ["legend-slab"],
  "c-legend-level1-demolished": ["legend-slab", "legend-level"], "c-legend-all-levels": ["legend-slab"], "c-legend-ground-unchanged": ["legend-slab", "legend-level"],
  "c-legend-level1-empty": ["legend-level"], "c-legend-level1-copy-unassigned": ["legend-level", "copy-keeps-status"], "c-legend-ground-after-copy": ["legend-slab", "legend-level"],
  "d-restore-legend-by-level": ["legend-slab", "legend-level", "backup-drops-lifecycle"], "final-reload-legend-by-level": ["legend-slab", "legend-level", "backup-drops-lifecycle"],
  "a-demolition-schedule": ["demolition-slab", "demolition-roof"], "a-salvage-schedule": ["demolition-slab", "demolition-roof"],
  "b-demolition-none": ["demolition-slab", "demolition-roof"], "b-salvage-none": ["demolition-slab", "demolition-roof"],
  "c-demolition-copy": ["demolition-slab", "demolition-roof"], "c-salvage-copy": ["demolition-slab", "demolition-roof"],
  "b-materials-new-slab": ["materials-slab"], "c-materials-new-slab": ["materials-slab"],
  "a-repair-window": ["repair-other"], "a-repair-level-is-the-hosts": ["repair-other", "repair-level-general"], "b-repair-roof": ["repair-other"], "c-repair-roof": ["repair-other"],
  "a-stage-excluded": ["stage-slab"], "b-stage-excluded": ["stage-slab"], "c-stage-excluded": ["stage-slab"],
  "c-copy-stored-unassigned": ["copy-keeps-status"], "c-copy-panel-row-unassigned": ["copy-keeps-status"], "c-copy-note-says-start-unassigned-and-copy-is-unassigned": ["copy-keeps-status", "copy-note-wording"],
  "d-backup-file-holds-lifecycle": ["backup-drops-lifecycle"], "d-restore-statuses": ["backup-drops-lifecycle"], "d-restore-panel-counts": ["backup-drops-lifecycle"],
  "d-restore-again-same": ["backup-drops-lifecycle"], "final-reload-statuses": ["backup-drops-lifecycle"], "final-reload-panel-counts": ["backup-drops-lifecycle"],
  "d-tampered-reference-refused": ["restore-reference"], "d-tampered-design-unchanged": ["backup-drops-lifecycle"],
};
const expectedFailing = (v) => Object.entries(TAGS).filter(([, vs]) => vs.includes(v)).map(([id]) => id).sort();

// ---------------------------------------------------------------- evidence
const evidence = {
  schema: "xray.ph01.lifecycle-kinds/v1", mode: red ? "expect-red" : "green", variant, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/ph01-kinds.mjs", sha256: sha(readFileSync(new URL(import.meta.url))) },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: outsideChanges() },
  expected: { figures: EVIDENCE_FIGURES, countsA: COUNTS_A, countsB: COUNTS_B, countsCAll: COUNTS_C_ALL },
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const near = (a, b, tol = 5e-4) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
const outDirName = red ? `runs-expect-red-${variant}` : "runs-green";
let shotIndex = 0;

// ---------------------------------------------------------------- page readers
const canvasSel = 'canvas[aria-label="Live architectural 3D model"]';
const legendSel = '[data-testid="architect-lifecycle-legend"]';
async function legend(page) {
  const rows = await page.locator(legendSel + " li").evaluateAll((lis) => lis.map((li) => ({ label: li.children[1].textContent.trim(), count: Number(li.querySelector("b").textContent), color: getComputedStyle(li.querySelector(".architect-lifecycle-swatch")).backgroundColor })));
  return rows;
}
const legendCounts = (rows) => Object.fromEntries(rows.map((r) => [r.label.toLowerCase(), r.count]));
const sameCounts = (got, want) => STATUSES.every((s) => got[s] === want[s]);
const panelCounts = (page) => page.locator(".alteration-counts > div").evaluateAll((ds) => Object.fromEntries(ds.map((d) => [d.querySelector("dt").textContent.trim().toLowerCase(), Number(d.querySelector("dd").textContent)])));
const panelRows = (page) => page.locator(".alteration-table tbody tr").evaluateAll((trs) => trs.map((tr) => ({ name: tr.querySelector("button").textContent.trim(), kind: tr.querySelector("small").textContent.split("·")[0].trim(), level: (tr.querySelector("small").textContent.split("·")[1] ?? "").trim(), status: tr.children[1].textContent.trim(), ref: tr.children[2].textContent.trim() })));
const stored = (page) => page.evaluate(() => {
  const id = document.querySelector(`canvas[aria-label="Live architectural 3D model"]`)?.dataset.projectId ?? null;
  const raw = id ? localStorage.getItem(`xray:architect:v1:${encodeURIComponent(id)}`) : null;
  return { id, project: raw ? JSON.parse(raw) : null };
});
/** name -> { status, reference, level, disposition } for every wall, opening, slab and roof of a project (a stored project or a backup file). */
function lifecycleOf(project) {
  const levelName = new Map(project.levels.map((l) => [l.id, l.name])), wallById = new Map(project.walls.map((w) => [w.id, w]));
  const out = {};
  const put = (name, e, level, extra = {}) => { out[name] = { status: e.lifecycle?.status ?? null, reference: e.lifecycle?.reference ?? null, level, ...extra }; };
  for (const w of project.walls) put(w.name, w, levelName.get(w.levelId), { repair: w.repairBasis ? w.repairBasis.height : null });
  for (const o of project.openings) put(o.tag, o, levelName.get(wallById.get(o.wallId)?.levelId), { disposition: o.demolitionDisposition ? o.demolitionDisposition.kind + ":" + o.demolitionDisposition.reference : null });
  for (const s of project.slabs) put(s.name, s, levelName.get(s.levelId));
  for (const r of project.roofs) put(r.name, r, levelName.get(r.levelId));
  return out;
}
const statusesOf = (lc) => Object.fromEntries(Object.entries(lc).map(([k, v]) => [k, v.status]));
const matches = (lc, table, levelOf = () => "Ground") => Object.entries(table).every(([name, [status, ref]]) => lc[name] && lc[name].status === status && lc[name].reference === ref && lc[name].level === levelOf(name));
async function waitStored(page) {
  await page.waitForFunction(() => {
    const c = document.querySelector(`canvas[aria-label="Live architectural 3D model"]`); if (!c) return false;
    const raw = localStorage.getItem(`xray:architect:v1:${encodeURIComponent(c.dataset.projectId)}`); if (!raw) return false;
    return JSON.parse(raw).revision === Number(document.querySelector("section.architect-workspace")?.dataset.designRevision);
  }, null, { timeout: 20000 });
}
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
// A family counts as "present" from this share of the canvas, and "absent" below the second one. Measured shares are in the evidence.
const PRESENT = 0.01, ROOF_PRESENT = 0.08, ABSENT = 0.002;

// ---------------------------------------------------------------- the journey
async function journey(browser, vp) {
  const errors = [], checks = [], figures = {};
  const check = (id, ok, detail) => { checks.push({ id, ok: !!ok, detail: clean(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1200) }); console.log(`[${vp.name}] ${ok ? "ok  " : "FAIL"} ${id}`); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { check("step-" + name + "-completed", false, e instanceof Error ? e.message : String(e)); } };
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const shot = async (label, selector, { inRed = false, element = false, block = "center" } = {}) => {
    if (red && !inRed) return;
    shotIndex++;
    const rel = `${outDirName}/${vp.name}/${String(shotIndex).padStart(2, "0")}-${label}.png`, path = join(packageDir, rel);
    mkdirSync(dirname(path), { recursive: true });
    let bytes;
    if (element) {
      const el = page.locator(selector).first();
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
  const row = (name) => page.locator(".alteration-table tbody tr").filter({ has: page.getByRole("button", { name, exact: true }) });
  const openPanel = async () => { if (!(await page.locator("details.alteration-panel").evaluate((d) => d.open))) await page.locator(".alteration-panel summary").click(); };
  const clearSelection = async () => {
    const box = await page.locator("svg.architect-plan").boundingBox();
    await page.mouse.click(box.x + 6, box.y + box.height - 6);
    await page.waitForFunction((sel) => document.querySelector(sel)?.dataset.selected === "", canvasSel, { timeout: 10000 });
  };
  const assign = async (name, status, ref) => {
    await row(name).getByRole("button", { name, exact: true }).click();
    await page.getByLabel("Alteration work status").selectOption(status);
    await page.locator(".alteration-editor textarea").first().fill(ref);
    await page.getByRole("button", { name: "Apply work status" }).click();
    await page.waitForFunction(({ name: n, label }) => [...document.querySelectorAll(".alteration-table tbody tr")].some((tr) => tr.querySelector("button").textContent.trim() === n && tr.children[1].textContent.trim() === label), { name, label: LABEL[status] }, { timeout: 15000 });
  };
  const assignTable = async (table, skip = () => false) => { for (const [name, [status, ref]] of Object.entries(table)) if (!skip(name)) await assign(name, status, ref); await waitStored(page); };
  const reopenWorkspace = async () => {
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.locator(canvasSel).waitFor({ timeout: 90000 });
    await page.locator(legendSel).waitFor();
    await page.waitForTimeout(1500);
  };
  const phaseButton = (k) => page.locator(`[data-visibility-group="phase"] [data-visibility-facet="phase:${k}"]`);
  const phase = (k) => ({ click: async () => {
    const details = page.getByTestId("model-visibility-details");
    await details.waitFor({ timeout: 15000 });
    if (!(await details.evaluate((d) => d.open))) await details.locator("summary").click();
    await phaseButton(k).click();
  } });
  const visibleIds = async () => JSON.parse(await page.locator(canvasSel).evaluate((c) => c.dataset.visibleObjectIds));
  const idsOf = (project, pred) => {
    const all = [...project.walls.map((x) => [x.id, x.name]), ...project.openings.map((x) => [x.id, x.tag]), ...project.slabs.map((x) => [x.id, x.name]), ...project.roofs.map((x) => [x.id, x.name])];
    return all.filter(([, n]) => pred(n)).map(([id]) => id).sort();
  };
  const setLevel = async (index) => { await page.getByLabel("Design level").selectOption({ index }); await page.waitForTimeout(900); };
  const legendNow = async () => legendCounts(await legend(page));
  // the stage review (before and proposed), its figures and the schedules
  const review = async (reference) => {
    if (!(await page.locator("details.alteration-stage-preview").evaluate((d) => d.open))) await page.locator(".alteration-stage-preview summary").click();
    await page.locator(".alteration-stage-content input[placeholder^='Document']").fill(reference);
    const box = page.locator(".alteration-stage-confirm input");
    if (!(await box.isChecked())) await box.check();
    await page.getByRole("button", { name: "Review stage geometry" }).click();
    await page.getByRole("tab", { name: /^Wall breakdown/ }).waitFor({ timeout: 15000 });
  };
  const tab = async (name) => { await page.getByRole("tab", { name: new RegExp("^" + name) }).click(); await page.waitForTimeout(250); return (await page.locator(".alteration-schedule-view").innerText()).replace(/\s+/g, " "); };
  const tabLabel = async (name) => (await page.getByRole("tab", { name: new RegExp("^" + name) }).innerText()).trim();
  const num = (t, label) => Number(((t.match(new RegExp(label + " ([\\d.]+) ")) ?? [])[1]));
  const stageSelect = (which) => page.locator('select[aria-label="Alteration preview stage"]').selectOption(which);
  const excluded = async () => Number(((await page.locator(".alteration-stage-content p.alteration-stage-note").allInnerTexts()).join(" | ").match(/(\d+) elements? excluded from this stage/) ?? [])[1]);
  const breakdown = async () => {
    const head = await page.locator("dl.alteration-volume-values > div").evaluateAll((ds) => Object.fromEntries(ds.map((d) => [d.querySelector("dt").textContent.trim(), d.querySelector("dd").textContent.trim()])));
    const rows = await page.locator('table[aria-label="Lifecycle volume breakdown"] tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
    const n = (t) => (/^—$|^-$/.test(t) ? null : Number(t.replace(/[^\d.\-]/g, "")));
    const get = (label) => { const r = rows.find((x) => x[0].startsWith(label)); return r ? { before: n(r[1]), proposed: n(r[2]) } : null; };
    return { before: n(head.Before), proposed: n(head.Proposed), existing: get("Existing"), demolished: get("Demolished"), new: get("New"), repaired: get("Repaired"), shared: get("Shared") };
  };
  /** Walls are all existing: the breakdown says Existing = the whole wall volume at both stages and nothing else. */
  const wallBreakdownOk = (b) => !!b.existing && near(b.before, WALL_TOTAL_M3, 2e-5) && near(b.proposed, WALL_TOTAL_M3, 2e-5) && near(b.existing.before, WALL_TOTAL_M3, 2e-5) && near(b.existing.proposed, WALL_TOTAL_M3, 2e-5)
    && (b.demolished?.before ?? 0) === 0 && b.demolished?.proposed === null && b.new?.before === null && (b.new?.proposed ?? 0) === 0 && (b.repaired?.before ?? 0) === 0 && (b.repaired?.proposed ?? 0) === 0 && (b.shared?.before ?? 0) === 0 && (b.shared?.proposed ?? 0) === 0;
  const hueOf = async () => { await page.waitForTimeout(900); return hues(page); };
  const roofToggle = async (on) => { const box = page.getByLabel("Roof", { exact: true }); if (on) await box.check(); else await box.uncheck(); await page.waitForTimeout(1300); };
  const download = async (button) => { const [d] = await Promise.all([page.waitForEvent("download"), button.click()]); return readFileSync(await d.path()); };
  const restoreFile = async (name, text) => {
    await page.locator('input[type="file"][accept=".json"]').setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
  };
  const dialogOrError = async () => {
    await page.waitForFunction(() => document.querySelector("[data-design-backup-preview]") || document.querySelector(".arch-error"), null, { timeout: 15000 });
    const dialog = (await page.locator("[data-design-backup-preview]").count()) > 0;
    const alert = (await page.locator(".arch-error").count()) > 0 ? clean(await page.locator(".arch-error").first().innerText()) : "";
    return { dialog, alert };
  };
  const dismissError = async () => { const b = page.getByRole("button", { name: "Dismiss drafting error" }); if (await b.count()) await b.first().click(); };

  try {
    await openDesignWorkspace(page);
    await page.locator(legendSel).waitFor();
    await openPanel();
    await step("design-inputs", async () => {
      const { project } = await stored(page);
      const byId = new Map(project.walls.map((w) => [w.id, w.name]));
      const s = project.slabs[0], r = project.roofs[0];
      const ok = project.levels.length === 1 && project.levels[0].height === LEVEL_H && project.walls.length === 5 && project.openings.length === 3 && project.slabs.length === 1 && project.roofs.length === 1
        && s.name === SLAB.name && JSON.stringify(s.points) === JSON.stringify(SLAB.points) && s.thickness === SLAB.thickness && s.material === SLAB.material
        && r.name === ROOF.name && JSON.stringify(r.points) === JSON.stringify(ROOF.points) && r.eaves === ROOF.eaves && r.edges.length === 4 && r.edges.every((e) => e.pitch === ROOF.pitch && !e.gable)
        && WALLS.every((w) => { const x = project.walls.find((q) => q.name === w.name); return x && x.a.join() === w.a.join() && x.b.join() === w.b.join() && x.height === LEVEL_H && thick(w) === x.layers.reduce((a, l) => a + l.thickness, 0); })
        && OPENINGS.every((o) => { const x = project.openings.find((q) => q.tag === o.tag); return x && byId.get(x.wallId) === o.wall && x.offset === o.offset && x.width === o.width && x.height === o.height && x.sill === o.sill; })
        && [...project.walls, ...project.openings, ...project.slabs, ...project.roofs].every((e) => !e.lifecycle);
      check("design-inputs-match-constants", ok, { slab: s && { name: s.name, thickness: s.thickness, material: s.material }, roof: r && { eaves: r.eaves, pitches: r.edges.map((e) => e.pitch) } });
    });
    check("independent-figures-agree", near(WALL_TOTAL_M3, WALL_TOTAL_HAND_M3, 2e-6) && near(ROOF_SLOPE_M2, ROOF_SLOPE_M2_SECOND, 1e-9) && near(SLAB_AREA_M2, 54, 1e-12) && near(SLAB_VOL_M3, 8.1, 1e-12),
      { wallClipping: WALL_TOTAL_M3, wallHand: WALL_TOTAL_HAND_M3, roofFaces: ROOF_SLOPE_M2, roofPlanOverCosine: ROOF_SLOPE_M2_SECOND, slabAreaM2: SLAB_AREA_M2, slabVolM3: SLAB_VOL_M3 });

    // ================= A. floor and roof removed, a window repaired, a door removed leaving its aperture
    await step("a-classify", async () => {
      await assignTable(SCEN_A, (n) => false);
      await row("D02").getByRole("button", { name: "D02", exact: true }).click();
      await page.getByLabel("Opening disposition", { exact: true }).selectOption("retain-void");
      await page.getByLabel("Opening disposition reference (required)").fill(A_RETAIN_VOID);
      await page.getByRole("button", { name: "Save retained void" }).click();
      await page.getByText(`Saved retain-void: ${A_RETAIN_VOID}`).waitFor({ timeout: 15000 });
      await waitStored(page);
      const lc = lifecycleOf((await stored(page)).project);
      check("a-stored-statuses", matches(lc, SCEN_A) && lc.D02.disposition === "retain-void:" + A_RETAIN_VOID && lc["Wall 1"].disposition === undefined, { statuses: statusesOf(lc), d02: lc.D02.disposition });
    });
    // the page is left, (red runs) the break is written while no page is open, and the stored design is loaded again
    await step("a-reload-point", async () => {
      await page.goto("about:blank");
      if (red) breakInfo = await applyBreak();
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      const watched = red ? [...new Set(VARIANTS[variant].map((k) => EDITS[k].file))] : [];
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
      const lc = lifecycleOf((await stored(page)).project);
      check("a-stored-design-loaded-again", matches(lc, SCEN_A), { statuses: statusesOf(lc) });
      await openPanel();
    });
    await step("a-panel-and-legend", async () => {
      const counts = await panelCounts(page), rows = await panelRows(page);
      check("a-panel-counts", sameCounts(counts, COUNTS_A), { panel: counts, expected: COUNTS_A });
      check("a-panel-rows", Object.entries(SCEN_A).every(([n, [s, r]]) => { const x = rows.find((q) => q.name === n); return x && x.kind === KIND_OF(n) && x.status === LABEL[s] && x.ref === r && x.level === "Ground"; }) && rows.length === 10, rows.map((r) => `${r.name}:${r.status}`).join(" "));
      await clearSelection();
      const roofOn = await legendNow();
      check("a-legend-roof-on", sameCounts(roofOn, COUNTS_A), { legend: roofOn, expected: COUNTS_A });
      await roofToggle(false);
      const roofOff = await legendNow();
      check("a-legend-roof-off", sameCounts(roofOff, COUNTS_A_ROOF_OFF), { legend: roofOff, expected: COUNTS_A_ROOF_OFF });
      const h = await hueOf();
      figures.aHueRoofOff = h.counts;
      // roof hidden: the floor is red (demolished), the walls blue (existing), nothing is green (nothing is new)
      check("a-hue-floor-red-roof-off", frac(h, "red") >= PRESENT, { family: "red", pixels: h.counts.red, fraction: Math.round(frac(h, "red") * 1e5) / 1e5, minimum: PRESENT });
      check("a-hue-walls-blue-no-green-roof-off", frac(h, "blue") >= PRESENT && frac(h, "green") < ABSENT, { blue: Math.round(frac(h, "blue") * 1e5) / 1e5, green: Math.round(frac(h, "green") * 1e5) / 1e5 });
      await shot("a-3d-roof-hidden-floor-red", ".architect-3d", { inRed: true, element: true });
      await roofToggle(true);
      const hr = await hueOf();
      figures.aHueRoofOn = hr.counts;
      check("a-hue-roof-red-roof-on", frac(hr, "red") >= ROOF_PRESENT && frac(hr, "green") < ABSENT, { red: Math.round(frac(hr, "red") * 1e5) / 1e5, green: Math.round(frac(hr, "green") * 1e5) / 1e5, minimum: ROOF_PRESENT });
      await shot("a-3d-roof-shown-roof-red", ".architect-3d", { inRed: false, element: true });
      await roofToggle(false);
    });
    await step("a-phase", async () => {
      const canvas = page.locator(canvasSel), { project } = await stored(page);
      const all = await visibleIds();
      // nothing is new in A: hiding the proposed phase removes nothing; hiding the before phase removes exactly the demolished elements
      await phase("proposed").click(); await page.waitForTimeout(900);
      const noProposed = await visibleIds();
      check("a-phase-hide-proposed-removes-nothing", JSON.stringify([...noProposed].sort()) === JSON.stringify([...all].sort()) && all.length === idsOf(project, (n) => n !== "Main roof").length, { shown: noProposed.length, all: all.length });
      await phase("proposed").click(); await page.waitForTimeout(600);
      await phase("before").click(); await page.waitForTimeout(900);
      const noBefore = await visibleIds();
      const expect = idsOf(project, (n) => n !== "Main roof" && SCEN_A[n][0] !== "demolished");
      check("a-phase-hide-before-ids", JSON.stringify([...noBefore].sort()) === JSON.stringify(expect), { shown: noBefore.length, expected: expect.length, removed: all.length - noBefore.length });
      await shot("a-3d-before-hidden", ".architect-3d", { inRed: false, element: true });
      await shot("a-3d-before-hidden-filter", '[data-testid="architect-model-visibility"]', { inRed: false, element: true });
      await phase("before").click(); await page.waitForTimeout(600);
      void canvas;
    });
    await step("a-stage-and-schedules", async () => {
      await review("Synthetic survey S-PH01K rev A");
      const b = await breakdown();
      check("a-breakdown-walls-only", wallBreakdownOk(b), { page: b, expected: WALL_TOTAL_M3 });
      await shot("a-stage-wall-breakdown", ".alteration-stage-quantities", { inRed: false });
      const exBefore = await excluded();
      await stageSelect("proposed"); await page.waitForTimeout(400);
      const exProposed = await excluded();
      check("a-stage-excluded", exBefore === EXCLUDED.A.before && exProposed === EXCLUDED.A.proposed, { before: exBefore, proposed: exProposed, expected: EXCLUDED.A });
      const openProposed = await tab("Stage openings");
      await stageSelect("before"); await page.waitForTimeout(300);
      const openBefore = await tab("Stage openings");
      const pick = (t) => [...t.matchAll(/\b(D01|D02|W01) (door|window|void) Ground Wall \d [\d× ]+mm \d+ mm [a-z]+ \/ [a-z]+ (existing|demolished|repaired|new) (\S+)/g)].map((m) => `${m[1]}:${m[2]}:${m[3]}:${m[4]}`).sort();
      check("a-stage-openings", JSON.stringify(pick(openBefore)) === JSON.stringify(["D01:door:existing:existing-retained", "D02:door:demolished:scheduled-for-demolition", "W01:window:repaired:repaired"])
        && JSON.stringify(pick(openProposed)) === JSON.stringify(["D01:door:existing:existing-retained", "D02:void:demolished:retained-void", "W01:window:repaired:repaired"]) && /Retained voids 0/.test(openBefore) && /Retained voids 1/.test(openProposed), { before: pick(openBefore), proposed: pick(openProposed) });
      const demo = await tab("Demolition"), demoLabel = await tabLabel("Demolition");
      check("a-demolition-schedule", /^Demolition \(3\)$/.test(demoLabel)
        && demo.includes("D02 (door) opening Ground") && demo.includes(`Ground slab (Concrete) slab Ground Area: ${SLAB_AREA_M2.toFixed(3)}m², T: ${SLAB.thickness}mm ${SLAB_AREA_M2.toFixed(3)} m² ${SLAB_VOL_M3.toFixed(3)} m³ demolish-slab`)
        && demo.includes(`Main roof Covering roof Ground Slope area: ${ROOF_SLOPE_M2.toFixed(3)}m², Eaves: ${ROOF.eaves}mm ${ROOF_SLOPE_M2.toFixed(3)} m² — demolish-roof-covering`)
        && near(num(demo, "Demolished solid volume"), Number(DEMO_A.volume.toFixed(3)), 5e-4) && near(num(demo, "Demolished net area"), Number(DEMO_A.area.toFixed(2)), 5e-3) && !/Wall \d wall/.test(demo),
        { label: demoLabel, volume: num(demo, "Demolished solid volume"), area: num(demo, "Demolished net area"), expected: DEMO_A });
      await shot("a-demolition-schedule", ".alteration-stage-quantities", { inRed: true });
      const salv = await tab("Salvage"), salvLabel = await tabLabel("Salvage");
      const bulk = [...salv.matchAll(/(Ground slab \(Concrete\) \/ Concrete|D02 \(door\) \/ D02 \(door\)) \S+ ([\d.]+) m³ ([\d.]+)x ([\d.]+) m³/g)].map((m) => ({ row: m[1], net: Number(m[2]), bulking: Number(m[3]), gross: Number(m[4]) }));
      check("a-salvage-schedule", /^Salvage & disposal \(3\)$/.test(salvLabel) && near(num(salv, "Net demolished volume"), Number(DEMO_A.volume.toFixed(3)), 5e-4) && salv.includes("Main roof Covering / Main roof Covering covering/finish —")
        && bulk.length === 2 && bulk.every((r) => near(r.gross, r.net * r.bulking, 1.5e-3)) && near(bulk.find((r) => r.row.startsWith("Ground slab"))?.net, SLAB_VOL_M3, 5e-4),
        { label: salvLabel, net: num(salv, "Net demolished volume"), expected: DEMO_A.volume, bulk });
      const rep = await tab("Repair"), repLabel = await tabLabel("Repair");
      check("a-repair-window", /^Repair \(1\)$/.test(repLabel) && /W01 opening \S+ Existing dimensions Remediated in-situ In-situ /.test(rep) && near(num(rep, "Total repair volume"), 0, 5e-4) && !/ wall /.test(rep), { label: repLabel, text: rep.slice(0, 300) });
      // An opening has no level of its own: the Repair schedule lists the window on the level of its host wall (it read "General" before commit 7ca7a08bb).
      check("a-repair-level-is-the-hosts", /W01 opening Ground /.test(rep) && !/ General /.test(rep), { row: "W01 opening Ground", window: "on Ground, host Wall 1" });
      await shot("a-repair-schedule", ".alteration-stage-quantities", { inRed: false });
      const mat = await tab("Materials"), matLabel = await tabLabel("Materials");
      check("a-materials-none", /^Materials & sync \(0\)$/.test(matLabel) && /No new or repaired material layers in this project\./.test(mat) && near(num(mat, "Total net volume"), 0, 5e-4), { label: matLabel });
      await page.getByRole("tab", { name: /^Wall breakdown/ }).click();
    });
    await step("a-self-walk", async () => {
      // duplicate: the same status and reference applied again to the slab changes nothing
      const before = { counts: await panelCounts(page), lc: lifecycleOf((await stored(page)).project) };
      await assign(SLAB.name, "demolished", SCEN_A[SLAB.name][1]); await page.waitForTimeout(500);
      const after = { counts: await panelCounts(page), lc: lifecycleOf((await stored(page)).project) };
      check("a-duplicate-reapply-slab", JSON.stringify(before) === JSON.stringify(after) && (await panelRows(page)).filter((r) => r.name === SLAB.name).length === 1, { counts: after.counts });
      // undo: a change of the slab to New and one Undo put Demolished back, in the panel, the store and the legend
      await assign(SLAB.name, "new", REF("floor slab replaced"));
      await waitStored(page);
      const changed = (await panelCounts(page)).new === 1;
      await page.getByRole("button", { name: /^Undo:/ }).click(); await page.waitForTimeout(700);
      await waitStored(page);
      const lc = lifecycleOf((await stored(page)).project), counts = await panelCounts(page), lg = await legendNow();
      check("a-undo-restores-slab", changed && lc[SLAB.name].status === "demolished" && lc[SLAB.name].reference === SCEN_A[SLAB.name][1] && sameCounts(counts, COUNTS_A) && sameCounts(lg, COUNTS_A_ROOF_OFF), { counts, legend: lg, slab: lc[SLAB.name] });
      // empty: clearing the slab's assignment makes it Unassigned and the stage review refuses, naming exactly that element
      await row(SLAB.name).getByRole("button", { name: SLAB.name, exact: true }).click();
      await page.getByRole("button", { name: "Clear assignment" }).click(); await page.waitForTimeout(600);
      const counts2 = await panelCounts(page);
      if (!(await page.locator("details.alteration-stage-preview").evaluate((d) => d.open))) await page.locator(".alteration-stage-preview summary").click();
      await page.locator(".alteration-stage-content input[placeholder^='Document']").fill("Synthetic survey S-PH01K clear");
      const confirmBox = page.locator(".alteration-stage-confirm input");
      if (!(await confirmBox.isChecked())) await confirmBox.check();
      await page.getByRole("button", { name: "Review stage geometry" }).click(); await page.waitForTimeout(600);
      const blockers = await page.locator(".alteration-stage-blockers li").allInnerTexts();
      check("a-clear-assignment-refuses-review", counts2.unassigned === 1 && counts2.demolished === COUNTS_A.demolished - 1 && blockers.length === 1 && /Unassigned lifecycle prevents a complete before\/proposed model/.test(blockers[0]), { counts: counts2, blockers: blockers.map((b) => clean(b).slice(0, 160)) });
      await assign(SLAB.name, "demolished", SCEN_A[SLAB.name][1]); await waitStored(page);
    });

    // ================= B. a new floor and a repaired roof, nothing demolished
    await step("b-classify", async () => {
      await assignTable(SCEN_B, (n) => SCEN_A[n]?.[0] === SCEN_B[n]?.[0] && SCEN_A[n]?.[1] === SCEN_B[n]?.[1]);
      const lc = lifecycleOf((await stored(page)).project);
      check("b-stored-statuses", matches(lc, SCEN_B) && lc.D02.disposition === null, { statuses: statusesOf(lc), d02: lc.D02.disposition });
      await clearSelection();
      await roofToggle(true);
      const counts = await panelCounts(page), roofOn = await legendNow();
      check("b-panel-counts", sameCounts(counts, COUNTS_B), { panel: counts, expected: COUNTS_B });
      check("b-legend-roof-on", sameCounts(roofOn, COUNTS_B), { legend: roofOn, expected: COUNTS_B });
      const off = await (async () => { await roofToggle(false); return legendNow(); })();
      check("b-legend-roof-off", sameCounts(off, COUNTS_B_ROOF_OFF), { legend: off, expected: COUNTS_B_ROOF_OFF });
      const h = await hueOf();
      figures.bHueRoofOff = h.counts;
      check("b-hue-floor-green-roof-off", frac(h, "green") >= PRESENT && frac(h, "red") < ABSENT, { green: Math.round(frac(h, "green") * 1e5) / 1e5, red: Math.round(frac(h, "red") * 1e5) / 1e5, minimum: PRESENT });
      await shot("b-3d-roof-hidden-floor-green", ".architect-3d", { inRed: true, element: true });
      await roofToggle(true);
      const hr = await hueOf();
      figures.bHueRoofOn = hr.counts;
      check("b-hue-roof-amber-roof-on", frac(hr, "amber") >= ROOF_PRESENT && frac(hr, "red") < ABSENT, { amber: Math.round(frac(hr, "amber") * 1e5) / 1e5, red: Math.round(frac(hr, "red") * 1e5) / 1e5, minimum: ROOF_PRESENT });
      await shot("b-3d-roof-shown-roof-amber", ".architect-3d", { inRed: false, element: true });
      await roofToggle(false);
      // the proposed phase holds the one new element (the floor); the before phase holds none to remove
      const { project } = await stored(page), all = await visibleIds();
      await phase("proposed").click(); await page.waitForTimeout(900);
      const noProposed = await visibleIds();
      check("b-phase-hide-proposed-removes-floor", JSON.stringify(noProposed) === JSON.stringify(all.filter((id) => !idsOf(project, (n) => n === SLAB.name).includes(id))) && all.length - noProposed.length === 1, { removed: all.length - noProposed.length });
      await phase("proposed").click(); await page.waitForTimeout(600);
      await phase("before").click(); await page.waitForTimeout(900);
      const noBefore = await visibleIds();
      check("b-phase-hide-before-removes-nothing", JSON.stringify([...noBefore].sort()) === JSON.stringify([...all].sort()), { removed: all.length - noBefore.length });
      await phase("before").click(); await page.waitForTimeout(600);
    });
    await step("b-stage-and-schedules", async () => {
      await review("Synthetic survey S-PH01K rev B");
      const b = await breakdown();
      check("b-breakdown-walls-only", wallBreakdownOk(b), { page: b });
      const exBefore = await excluded();
      await stageSelect("proposed"); await page.waitForTimeout(400);
      const exProposed = await excluded();
      check("b-stage-excluded", exBefore === EXCLUDED.B.before && exProposed === EXCLUDED.B.proposed, { before: exBefore, proposed: exProposed, expected: EXCLUDED.B });
      const demo = await tab("Demolition"), demoLabel = await tabLabel("Demolition");
      check("b-demolition-none", /^Demolition \(0\)$/.test(demoLabel) && /No demolished elements in this project\./.test(demo) && near(num(demo, "Demolished solid volume"), 0, 5e-4), { label: demoLabel });
      const salvLabel = await tabLabel("Salvage");
      check("b-salvage-none", /^Salvage & disposal \(0\)$/.test(salvLabel), { label: salvLabel });
      const mat = await tab("Materials"), matLabel = await tabLabel("Materials");
      check("b-materials-new-slab", /^Materials & sync \(1\)$/.test(matLabel)
        && mat.includes(`Ground slab (Concrete) Ground slab new ${SLAB_AREA_M2.toFixed(3)} m² 0% ${SLAB_AREA_M2.toFixed(3)} m² ${SLAB_VOL_M3.toFixed(3)} m³`)
        && near(num(mat, "Total net volume"), SLAB_VOL_M3, 5e-4) && near(num(mat, "Total order area \\(with waste\\)"), SLAB_AREA_M2, 5e-3) && !/Main roof/.test(mat),
        { label: matLabel, total: num(mat, "Total net volume"), order: num(mat, "Total order area \\(with waste\\)") });
      await shot("b-materials-schedule", ".alteration-stage-quantities", { inRed: true });
      const rep = await tab("Repair"), repLabel = await tabLabel("Repair");
      check("b-repair-roof", /^Repair \(1\)$/.test(repLabel) && /Main roof roof Ground Existing dimensions Remediated in-situ In-situ /.test(rep) && near(num(rep, "Total repair volume"), 0, 5e-4) && !/Ground slab/.test(rep), { label: repLabel, text: rep.slice(0, 300) });
      await shot("b-repair-schedule", ".alteration-stage-quantities", { inRed: false });
      await page.getByRole("tab", { name: /^Wall breakdown/ }).click();
    });

    // ================= C. a second level: the floor is copied to it, and a copy starts unassigned
    await step("c-second-level", async () => {
      await roofToggle(true);
      await page.getByRole("button", { name: "Level", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('select[aria-label="Design level"]')?.options.length === 2, null, { timeout: 15000 });
      const names = await page.getByLabel("Design level").evaluate((s) => [...s.options].map((o) => o.textContent.trim()));
      const legend1 = await legendNow();
      check("c-new-level-added", names.length === 2 && /^Ground/.test(names[0]) && /^Level 1/.test(names[1]), names);
      check("c-legend-level1-empty", sameCounts(legend1, COUNTS_C_LEVEL1_EMPTY), { legend: legend1 });
      await setLevel(0);
      await openPanel();
      await row(SLAB.name).getByRole("button", { name: SLAB.name, exact: true }).click();
      const summary = page.locator("details.arch-transform > summary");
      await summary.scrollIntoViewIfNeeded();
      if ((await page.locator("details.arch-transform").getAttribute("open")) === null) await summary.click();
      await page.getByLabel("Copy as").selectOption("level");
      await page.getByLabel("Put the copy on level").selectOption({ label: "Level 1" });
      await page.getByRole("button", { name: "Copy…", exact: true }).click();
      await page.waitForTimeout(500);
      const previewText = clean(await page.locator("details.arch-transform").innerText());
      figures.copyPreview = previewText.slice(-400);
      await shot("c-copy-preview", "details.arch-transform", { inRed: false, block: "start" });
      await page.getByRole("button", { name: "Copy", exact: true }).click();
      await page.waitForTimeout(800);
      await waitStored(page);
      const { project } = await stored(page);
      const copy = project.slabs.find((s) => s.name === COPY_NAME), level1 = project.levels[1];
      const orig = project.slabs.find((s) => s.name === SLAB.name);
      check("c-copy-stored-unassigned", !!copy && copy.levelId === level1.id && copy.lifecycle === undefined && copy.thickness === SLAB.thickness && JSON.stringify(copy.points) === JSON.stringify(SLAB.points) && orig.lifecycle?.status === "new" && orig.levelId === project.levels[0].id, { copy: copy && { level: copy.levelId === level1.id ? "Level 1" : "other", lifecycle: copy.lifecycle ?? null }, original: orig.lifecycle?.status });
      // The preview says what happens: a copy starts Unassigned (it said "start as new work" before commit f5652fa44, while the copy was Unassigned, not New).
      check("c-copy-note-says-start-unassigned-and-copy-is-unassigned", /Copies start unassigned: an existing, demolished, new or repaired status is not copied\./.test(previewText) && !/new work/.test(previewText) && copy?.lifecycle === undefined, { note: "Copies start unassigned", copyStatus: copy?.lifecycle?.status ?? "none" });
      await openPanel();
      const rows = await panelRows(page);
      const r = rows.find((x) => x.name === COPY_NAME);
      check("c-copy-panel-row-unassigned", !!r && r.kind === "slab" && r.level === "Level 1" && r.status === "Unassigned" && r.ref === "No reference" && rows.length === 11, { row: r, rows: rows.length });
      await setLevel(1);
      const l1 = await legendNow();
      check("c-legend-level1-copy-unassigned", sameCounts(l1, COUNTS_C_LEVEL1_COPY_UNASSIGNED), { legend: l1, expected: COUNTS_C_LEVEL1_COPY_UNASSIGNED });
      await setLevel(0);
      const g = await legendNow();
      check("c-legend-ground-after-copy", sameCounts(g, COUNTS_C_GROUND), { legend: g, expected: COUNTS_C_GROUND });
    });
    await step("c-classify-copy", async () => {
      await openPanel();
      await assign(COPY_NAME, "demolished", COPY_REF); await waitStored(page);
      await clearSelection();
      const lc = lifecycleOf((await stored(page)).project);
      check("c-stored-statuses", matches(lc, SCEN_B, (n) => "Ground") && lc[COPY_NAME].status === "demolished" && lc[COPY_NAME].reference === COPY_REF && lc[COPY_NAME].level === "Level 1", { copy: lc[COPY_NAME] });
      await setLevel(1);
      const l1 = await legendNow();
      check("c-legend-level1-demolished", sameCounts(l1, COUNTS_C_LEVEL1_DEMOLISHED), { legend: l1, expected: COUNTS_C_LEVEL1_DEMOLISHED });
      const h = await hueOf();
      figures.cHueLevel1 = h.counts;
      check("c-hue-level1-floor-red", frac(h, "red") >= PRESENT && frac(h, "green") < ABSENT && frac(h, "blue") < ABSENT, { red: Math.round(frac(h, "red") * 1e5) / 1e5, green: Math.round(frac(h, "green") * 1e5) / 1e5, minimum: PRESENT });
      await shot("c-level1-3d-demolished-floor", ".architect-3d", { inRed: true, element: true });
      await setLevel(0);
      const g = await legendNow();
      check("c-legend-ground-unchanged", sameCounts(g, COUNTS_C_GROUND), { legend: g, expected: COUNTS_C_GROUND });
      await page.getByLabel("All levels in 3D").check(); await page.waitForTimeout(1200);
      const all = await legendNow();
      check("c-legend-all-levels", sameCounts(all, COUNTS_C_ALL), { legend: all, expected: COUNTS_C_ALL });
      await shot("c-all-levels-3d", ".architect-3d", { inRed: false, element: true });
      await page.getByLabel("All levels in 3D").uncheck(); await page.waitForTimeout(800);
      const panel = await panelCounts(page);
      check("c-panel-counts", sameCounts(panel, COUNTS_C_PANEL), { panel, expected: COUNTS_C_PANEL });
    });
    await step("c-stage-and-schedules", async () => {
      await review("Synthetic survey S-PH01K rev C");
      const b = await breakdown();
      check("c-breakdown-walls-only", wallBreakdownOk(b), { page: b });
      const exBefore = await excluded();
      await stageSelect("proposed"); await page.waitForTimeout(400);
      const exProposed = await excluded();
      check("c-stage-excluded", exBefore === EXCLUDED.C.before && exProposed === EXCLUDED.C.proposed, { before: exBefore, proposed: exProposed, expected: EXCLUDED.C });
      const demo = await tab("Demolition"), demoLabel = await tabLabel("Demolition");
      check("c-demolition-copy", /^Demolition \(1\)$/.test(demoLabel) && demo.includes(`Ground slab 2 (Concrete) slab Level 1 Area: ${SLAB_AREA_M2.toFixed(3)}m², T: ${SLAB.thickness}mm ${SLAB_AREA_M2.toFixed(3)} m² ${SLAB_VOL_M3.toFixed(3)} m³ demolish-slab`)
        && near(num(demo, "Demolished solid volume"), Number(DEMO_C.volume.toFixed(3)), 5e-4) && near(num(demo, "Demolished net area"), Number(DEMO_C.area.toFixed(2)), 5e-3), { label: demoLabel, volume: num(demo, "Demolished solid volume"), area: num(demo, "Demolished net area") });
      await shot("c-demolition-level1-slab", ".alteration-stage-quantities", { inRed: false });
      const salvLabel = await tabLabel("Salvage"), salv = await tab("Salvage");
      check("c-salvage-copy", /^Salvage & disposal \(1\)$/.test(salvLabel) && near(num(salv, "Net demolished volume"), SLAB_VOL_M3, 5e-4) && /Ground slab 2 \(Concrete\) \/ Concrete/.test(salv), { label: salvLabel, net: num(salv, "Net demolished volume") });
      const mat = await tab("Materials"), matLabel = await tabLabel("Materials");
      check("c-materials-new-slab", /^Materials & sync \(1\)$/.test(matLabel) && mat.includes("Ground slab (Concrete) Ground slab new ") && !/Ground slab 2/.test(mat) && near(num(mat, "Total net volume"), SLAB_VOL_M3, 5e-4), { label: matLabel });
      const rep = await tab("Repair"), repLabel = await tabLabel("Repair");
      check("c-repair-roof", /^Repair \(1\)$/.test(repLabel) && /Main roof roof Ground /.test(rep), { label: repLabel });
      await page.getByRole("tab", { name: /^Wall breakdown/ }).click();
    });

    // ================= D. the design backup and its restore
    let backupText = "";
    await step("d-backup", async () => {
      const bytes = await download(page.getByRole("button", { name: "Backup", exact: true }));
      backupText = bytes.toString("utf8");
      const file = JSON.parse(backupText), { project } = await stored(page);
      const lcFile = lifecycleOf(file), lcStored = lifecycleOf(project);
      const levels = file.levels.map((l) => l.name);
      check("d-backup-file-holds-lifecycle", JSON.stringify(lcFile) === JSON.stringify(lcStored) && matches(lcFile, SCEN_B) && lcFile[COPY_NAME].status === "demolished" && lcFile[COPY_NAME].level === "Level 1" && lcFile[COPY_NAME].reference === COPY_REF && levels.length === 2,
        { fileStatuses: statusesOf(lcFile), levels, bytes: bytes.length });
      figures.backupBytes = bytes.length;
    });
    await step("d-replace-and-restore", async () => {
      await page.getByRole("button", { name: "Load demonstration" }).click();
      await page.getByRole("button", { name: "Confirm design change" }).click();
      await page.waitForFunction(() => document.querySelector('select[aria-label="Design level"]')?.options.length === 1, null, { timeout: 15000 });
      await waitStored(page);
      const lc0 = lifecycleOf((await stored(page)).project), counts0 = await legendNow();
      check("d-demonstration-replaces-design", Object.values(lc0).every((v) => v.status === null) && counts0.unassigned === 10, { legend: counts0 });
      await restoreFile("architect-design-backup.json", backupText);
      const seen = await dialogOrError();
      const holds = clean(await page.locator("[data-design-backup-preview]").innerText().catch(() => ""));
      check("d-restore-preview-lists-what-it-holds", seen.dialog && /2 slabs/.test(holds) && /5 walls/.test(holds) && /1 roof/.test(holds), holds.slice(0, 400));
      await shot("d-restore-preview", "[data-design-backup-preview]", { inRed: false });
      await page.getByRole("button", { name: "Confirm design change" }).click();
      await page.waitForFunction(() => document.querySelector('select[aria-label="Design level"]')?.options.length === 2, null, { timeout: 15000 });
      await waitStored(page);
      const lc = lifecycleOf((await stored(page)).project);
      check("d-restore-statuses", matches(lc, SCEN_B) && lc[COPY_NAME]?.status === "demolished" && lc[COPY_NAME]?.level === "Level 1" && lc[COPY_NAME]?.reference === COPY_REF, { statuses: statusesOf(lc) });
      await openPanel();
      const panel = await panelCounts(page);
      check("d-restore-panel-counts", sameCounts(panel, COUNTS_C_PANEL), { panel, expected: COUNTS_C_PANEL });
      await setLevel(0); const g = await legendNow(); await setLevel(1); const l1 = await legendNow(); await setLevel(0);
      check("d-restore-legend-by-level", sameCounts(g, COUNTS_C_GROUND) && sameCounts(l1, COUNTS_C_LEVEL1_DEMOLISHED), { ground: g, level1: l1 });
      await shot("d-restored-3d", ".architect-3d", { inRed: false, element: true });
      // duplicate: restoring the same file again leaves the same design
      const beforeAgain = JSON.stringify(lifecycleOf((await stored(page)).project));
      await restoreFile("architect-design-backup.json", backupText);
      await dialogOrError();
      await page.getByRole("button", { name: "Confirm design change" }).click(); await page.waitForTimeout(900);
      await waitStored(page);
      check("d-restore-again-same", JSON.stringify(lifecycleOf((await stored(page)).project)) === beforeAgain && matches(lifecycleOf((await stored(page)).project), SCEN_B), {});
    });
    await step("d-reload", async () => {
      await waitStored(page);
      const before = lifecycleOf((await stored(page)).project);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await reopenWorkspace();
      await openPanel();
      const lc = lifecycleOf((await stored(page)).project);
      check("final-reload-statuses", JSON.stringify(lc) === JSON.stringify(before) && matches(lc, SCEN_B) && lc[COPY_NAME]?.status === "demolished", { statuses: statusesOf(lc) });
      const names = await page.getByLabel("Design level").evaluate((s) => [...s.options].map((o) => o.textContent.trim()));
      const panel = await panelCounts(page);
      check("final-reload-panel-counts", sameCounts(panel, COUNTS_C_PANEL) && names.length === 2, { panel, levels: names });
      await setLevel(0); const g = await legendNow(); await setLevel(1); const l1 = await legendNow(); await setLevel(0);
      check("final-reload-legend-by-level", sameCounts(g, COUNTS_C_GROUND) && sameCounts(l1, COUNTS_C_LEVEL1_DEMOLISHED), { ground: g, level1: l1 });
      await shot("final-reload-legend", ".architect-3d", { inRed: false, element: true });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check("no-horizontal-overflow", overflow <= 1, { px: overflow });
    });
    await step("d-tampered", async () => {
      const file = JSON.parse(backupText);
      const tampered = (edit) => { const f = structuredClone(file); edit(f); return JSON.stringify(f, null, 2); };
      const before = JSON.stringify(lifecycleOf((await stored(page)).project));
      const cases = [
        ["d-tampered-reference-refused", "roof with an empty survey reference", (f) => { f.roofs[0].lifecycle = { status: "repaired", reference: "" }; }, /./],
        ["d-tampered-status-refused", "slab with the status 'planned'", (f) => { f.slabs[0].lifecycle = { status: "planned", reference: "Synthetic" }; }, /./],
        ["d-tampered-disposition-refused", "retain-void kept on a door that is not demolished", (f) => { const o = f.openings.find((x) => x.tag === "D01"); o.demolitionDisposition = { kind: "retain-void", reference: "Synthetic" }; }, /Retain-void disposition requires a demolished door or window/],
      ];
      for (const [id, what, edit, wording] of cases) {
        await restoreFile("tampered.json", tampered(edit));
        const seen = await dialogOrError();
        if (seen.dialog) await page.getByRole("button", { name: "Cancel change" }).click();
        await page.waitForTimeout(400);
        check(id, !seen.dialog && wording.test(seen.alert) && seen.alert.length > 0, { what, dialogOpened: seen.dialog, alert: seen.alert.slice(0, 300) });
        if (id === "d-tampered-status-refused") await shot("d-tampered-status-refused", ".arch-error", { inRed: false });
        await dismissError();
      }
      await waitStored(page);
      check("d-tampered-design-unchanged", JSON.stringify(lifecycleOf((await stored(page)).project)) === before && matches(lifecycleOf((await stored(page)).project), SCEN_B), {});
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
const norm = (t) => t.replace(/\?t=\d+/g, "").replace(/\/\/# sourceMappingURL=.*/g, "");
async function served(file) { const r = await fetch(baseUrl + file, { cache: "no-store" }); return norm(await r.text()); }
let brokenState = null;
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
    out.push({ file: rec.file, sha256: rec.originalSha256, restoredSha256: sha(readFileSync(rec.path)), identical: sameBytes, servedRestored: gone, blob: git(["hash-object", rec.file]), headBlob: git(["rev-parse", "HEAD:" + rec.file]) });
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
  const restoredOk = restores.length > 0 && restores.every((r) => r.identical && r.servedRestored && r.blob === r.headBlob) && evidence.runs.every((r) => !!r.break) && evidence.source.srcDiffAfterRun === "";
  const matched = evidence.redCheck.length === runViewports.length && evidence.redCheck.every((r) => r.unexpectedFailures.length === 0 && r.missingFailures.length === 0);
  evidence.result = matched && restoredOk && !evidence.failure ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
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
