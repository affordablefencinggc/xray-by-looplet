// I-01 DXF import/export with author layers (wk-i01, 2026-11-04). One browser journey per size, driven with real pointer events and real typing, read by an independent DXF reader.
//
// Phases (green runs all of them; an expected-red run runs the phases its break can show in):
//   export   a design is built with the tools: three author layers (Drafting, Existing hidden, Proposed locked) holding a spline, a circle, a filleted arc and two lines (Drafting), a polyline and a note
//            (Existing), a block made from drawn shapes, a second instance of it turned and scaled, and a second note (Proposed). Export DXF is clicked. ezdxf (readers/read_i01_export.py) reads the
//            downloaded file and compares it with the SAVED design (never with anything exported): audit, millimetres, the layer table and each layer's frozen or locked state, entity counts per layer,
//            every coordinate, the text, the block and its attribute values.
//   tamper   the exported file with one coordinate 0.1 mm out is imported (real click): the app says the design inside it no longer matches and reads the edit.
//   foreign  a DXF written by ezdxf (readers/make_foreign_dxf.py) in INCHES with layers (one frozen, one switched off, one locked), closed and open polylines, a line, a circle, an arc, text and an
//            INSERT is imported (real click, preview read, confirm). The millimetre geometry and the layers in the saved design are compared with values computed independently (by hand and by
//            ezdxf's own unit conversion). After a reload the layers and their states are still there. Edge files: no units, text only, a 69-character layer name and one layer named in two cases.
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node i01-layers.mjs http://127.0.0.1:8125/                       green
//   node i01-layers.mjs http://127.0.0.1:8125/ --expect-red=<name>   one deliberate break of the source, run in the phases it can show in; the source is restored and compared byte for byte
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { alerts, chooseTool, clickPlan, dragPlan, downloadOf, drawnIds, openPanel, plan, press, selectionText, storedProject, typeInto } from "./editor-lib.mjs";

const redArg = process.argv.find((a) => a.startsWith("--expect-red"));
const red = Boolean(redArg), variant = redArg?.split("=")[1] ?? "";
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8125/";
const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const A = "src/studio/architect/";
const sha256 = (b) => createHash("sha256").update(b).digest("hex");

// ---- the deliberate breaks ----------------------------------------------------------------------------------------------------------------------------------
// Each text must match exactly once; the file is put back afterwards. `mustFail` is the set of check ids that must fail (and no other), at both sizes.
const reader = (...ids) => ids.map((i) => "r-" + i);
const BREAKS = {
  "names-null": {
    what: "the exporter ignores the design's layer table: no layer names, so one LEVEL_ layer per level (the layer table AND every entity's layer)", phases: ["export"],
    edits: [{ file: A + "dxfLayers.ts", from: "if (!p.drawingLayers) return null;", to: "return null;" }],
    mustFail: reader("layer-table", "state-General", "state-Drafting", "state-Existing", "state-Proposed", "count-Drafting", "count-Existing", "count-Proposed", "count-General", "polyline-one", "spline-one", "circle-one", "lines", "arc-one", "text-one-0", "text-one-1", "insert-one-0", "insert-one-1"),
  },
  "entity-layer": {
    what: "the exporter writes the layer table but puts every entity on its level's LEVEL_ layer", phases: ["export"],
    edits: [{ file: A + "exchange.ts", from: "(names ? names.get(onLayer.get(id ?? \"\") ?? DEFAULT_LAYER_ID)! : \"LEVEL_\" + level.name.replace(/[^a-z0-9_-]/gi, \"_\"))", to: "(\"LEVEL_\" + level.name.replace(/[^a-z0-9_-]/gi, \"_\"))" }],
    mustFail: reader("entity-layers", "count-Drafting", "count-Existing", "count-Proposed", "count-General", "polyline-one", "spline-one", "circle-one", "lines", "arc-one", "text-one-0", "text-one-1", "insert-one-0", "insert-one-1"),
  },
  "frozen-flag": {
    what: "a hidden layer is written without the frozen flag", phases: ["export"],
    edits: [{ file: A + "dxfLayers.ts", from: "flags: (l.visible ? 0 : FROZEN) | (l.locked ? LOCKED : 0)", to: "flags: (l.locked ? LOCKED : 0)" }],
    mustFail: reader("state-Existing"),
  },
  "locked-flag": {
    what: "a locked layer is written without the locked flag", phases: ["export"],
    edits: [{ file: A + "dxfLayers.ts", from: "flags: (l.visible ? 0 : FROZEN) | (l.locked ? LOCKED : 0)", to: "flags: (l.visible ? 0 : FROZEN)" }],
    mustFail: reader("state-Proposed"),
  },
  "export-units": {
    what: "the exporter declares inches ($INSUNITS 1) for coordinates it writes in millimetres", phases: ["export"],
    edits: [{ file: A + "exchange.ts", from: "\"$INSUNITS\",\n    \"70\",\n    \"4\",", to: "\"$INSUNITS\",\n    \"70\",\n    \"1\"," }],
    mustFail: reader("units", "polyline-vertices", "spline-points", "spline-tolerance", "circle-geometry", "lines", "arc-centre-radius", "arc-ends", "arc-bulge", "text-place-0", "text-place-1", "insert-one-0", "insert-one-1"),
  },
  "import-inches": {
    what: "the importer reads a drawing in inches as if it were in millimetres", phases: ["foreign"],
    edits: [{ file: A + "exchange.ts", from: "({ 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 } as Record<number, number>)[units]", to: "({ 1: 1, 2: 304.8, 4: 1, 5: 10, 6: 1000 } as Record<number, number>)[units]" }],
    mustFail: ["f-lines-mm", "f-circle-mm", "f-arc-mm", "f-block-def-mm", "f-block-placed-mm"],
  },
  "import-hidden": {
    what: "the importer reads a frozen or switched-off layer as shown", phases: ["foreign"],
    edits: [{ file: A + "dxfLayers.ts", from: "hidden: (current.flags & 3) !== 0 || current.colour < 0", to: "hidden: false" }],
    mustFail: ["f-hidden-layers", "f-warning-hidden"],
  },
  "import-locked": {
    what: "the importer reads a locked layer as unlocked", phases: ["foreign"],
    edits: [{ file: A + "dxfLayers.ts", from: "locked: (current.flags & LOCKED) !== 0", to: "locked: false" }],
    mustFail: ["f-locked-layers", "f-warning-locked"],
  },
  "import-membership": {
    what: "the importer makes the layers but puts every object on the default layer", phases: ["foreign"],
    edits: [{ file: A + "exchange.ts", from: "if (layerId) item.layerId = layerId;", to: "if (false) item.layerId = layerId;" }],
    mustFail: ["f-membership"],
  },
};
if (red && !BREAKS[variant]) throw new Error(`--expect-red=<${Object.keys(BREAKS).join("|")}>`);
const PHASES = red ? BREAKS[variant].phases : ["export", "tamper", "foreign", "edge"];
const mode = red ? "expect-red-" + variant : "green";
const runsDir = red ? "runs-expect-red-" + variant : "runs-green";
const resultPath = join(import.meta.dirname, red ? `expect-red-${variant}.json` : "green.json");

const evidence = makeEvidence({ schema: "xray.i01-dxf-layers.v1", baseUrl, mode, repoRoot, sourcePaths: ["src"] });
evidence.phases = PHASES;
evidence.harness = { file: "browser/i01-layers.mjs", sha256: sha256(readFileSync(import.meta.filename)) };
evidence.python = {};
for (const f of ["read_i01_export.py", "make_foreign_dxf.py"]) evidence.python[f] = sha256(readFileSync(join(packageDir, "readers", f)));

// ---- files and the Python readers -------------------------------------------------------------------------------------------------------------------------
const keep = (vp, name, bytes, what) => {
  const relative = `${runsDir}/${vp.name}/${name}`, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, sha256: sha256(Buffer.from(bytes)), what });
  return path;
};
const python = (script, args) => {
  try { return { status: 0, out: execFileSync("python", ["-I", join(packageDir, "readers", script), ...args], { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 120_000 }) }; }
  catch (e) { return { status: e.status ?? 1, out: String(e.stdout ?? ""), err: String(e.stderr ?? "").split(/\r?\n/).slice(-6).join(" | ") }; }
};
const shot = async (page, vp, file, what, { inRed = false } = {}) => {
  if (red && !inRed) return;
  await page.waitForTimeout(250);
  const relative = `${runsDir}/${vp.name}/${file}`, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: relative, what, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha256(bytes) });
};

// ---- the arithmetic, written here (not the app's code) -----------------------------------------------------------------------------------------------
const flip = ([x, y]) => [x, y === 0 ? 0 : -y];
const flatText = (s) => String(s).replace(/\s+/g, " ").trim();
const nearPt = (a, b, tol = 1e-6) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);
const sameSegments = (got, want, tol = 1e-6) => got.length === want.length && want.every(([a, b]) => got.some(([c, d]) => (nearPt(a, c, tol) && nearPt(b, d, tol)) || (nearPt(a, d, tol) && nearPt(b, c, tol))));
const clamped = (n, p = 3) => [...Array(p + 1).fill(0), ...Array.from({ length: n - p - 1 }, (_, i) => i + 1), ...Array(p + 1).fill(n - p)];
/** The shapes of an instance, by the rule point = at + scale * R(turn) * member point (turn counter-clockwise in the design's own axes), in design millimetres. */
function place(def, inst) {
  const c = Math.cos((inst.rotation * Math.PI) / 180), s = Math.sin((inst.rotation * Math.PI) / 180), k = inst.scale;
  const at = ([x, y]) => [inst.at[0] + k * (c * x - s * y), inst.at[1] + k * (s * x + c * y)];
  return { lines: def.members.filter((m) => m.kind === "line").map((m) => [at(m.a), at(m.b)]), circles: def.members.filter((m) => m.kind === "circle").map((m) => ({ centre: at(m.center), radius: m.radius * k })) };
}
const layerNameOf = (p, o) => (p.drawingLayers ?? []).find((l) => l.id === o.layerId)?.name ?? "General";
const KINDS = { lines: "LINE", circles: "CIRCLE", arcs: "ARC", polylines: "LWPOLYLINE", splines: "SPLINE", blockInstances: "INSERT" };
const AUTHOR_KEYS = [...Object.keys(KINDS), "placedNotes"];
const OTHER_KEYS = ["walls", "slabs", "roofs", "grids", "roomTags", "freeDimensions"];

/** What the exported file must hold, from the SAVED design alone. `demoCounts` are the entity counts by type of the untouched demonstration's own export (read by ezdxf). */
function expectedExport(p, demoCounts) {
  const sheetScale = Number(p.sheet?.scale), scale = Number.isFinite(sheetScale) && sheetScale > 0 ? sheetScale : 50;
  const perLayer = {};
  for (const key of AUTHOR_KEYS) for (const o of p[key] ?? []) {
    const name = layerNameOf(p, o);
    if (name === "General") continue;
    const counts = (perLayer[name] ??= {});
    if (key === "placedNotes") counts.TEXT = (counts.TEXT ?? 0) + o.text.split("\n").length + (o.leaderTo ? 0 : 0);
    else counts[KINDS[key]] = (counts[KINDS[key]] ?? 0) + 1;
  }
  const def = p.blockDefinitions[0], poly = p.polylines[0], spline = p.splines[0], circle = p.circles[0], arc = p.arcs[0];
  const arcPoint = (angle) => flip([arc.center[0] + arc.radius * Math.cos(angle), arc.center[1] + arc.radius * Math.sin(angle)]);
  const TWO_PI = 2 * Math.PI, norm = (v) => { const r = ((v % TWO_PI) + TWO_PI) % TWO_PI; return r === 0 ? TWO_PI : r; };
  const sweep = arc.clockwise ? norm(arc.startAngle - arc.endAngle) : norm(arc.endAngle - arc.startAngle), midAngle = arc.clockwise ? arc.startAngle - sweep / 2 : arc.startAngle + sweep / 2;
  return {
    dxfversion: "AC1027",
    layers: p.drawingLayers.map((l) => ({ name: l.name, hidden: !l.visible, locked: l.locked })),
    generalCounts: demoCounts, perLayer,
    polyline: { layer: layerNameOf(p, poly), points: poly.points.map(flip), closed: poly.closed },
    spline: { layer: layerNameOf(p, spline), degree: 3, controlPoints: spline.controlPoints.map(flip), knots: clamped(spline.controlPoints.length), tolerance: spline.tolerance },
    circle: { layer: layerNameOf(p, circle), centre: flip(circle.center), radius: circle.radius },
    lines: p.lines.map((l) => ({ layer: layerNameOf(p, l), a: flip(l.a), b: flip(l.b) })),
    arc: { layer: layerNameOf(p, arc), centre: flip(arc.center), radius: arc.radius, endA: arcPoint(arc.startAngle), endB: arcPoint(arc.endAngle), mid: arcPoint(midAngle) },
    texts: p.placedNotes.map((n) => ({ layer: layerNameOf(p, n), text: n.text, at: flip(n.point), height: (n.heightMm ?? 2.5) * scale })),
    blockDefinition: { name: def.name, lines: def.members.filter((m) => m.kind === "line").length, circles: def.members.filter((m) => m.kind === "circle").length, attributes: def.attributes.map((a) => ({ tag: a.tag, default: a.defaultValue })) },
    inserts: p.blockInstances.map((i) => { const s = place(def, i); return { layer: layerNameOf(p, i), name: def.name, at: flip(i.at), scale: i.scale, attrib: Object.fromEntries(def.attributes.map((a) => [a.tag, i.values[a.tag] ?? a.defaultValue])), placed: { lines: s.lines.map(([a, b]) => [flip(a), flip(b)]), circle: { centre: flip(s.circles[0].centre), radius: s.circles[0].radius } } }; }),
  };
}

/** A recorder of named checks with stable ids. The ids are what the expected-red runs name. */
function recorder(run) {
  const results = [];
  const check = (id, name, ok, detail) => { const r = { id, name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) }; results.push(r); evidence.checks.push({ run: run.name, ...r }); if (!r.ok) console.log(`  FAIL ${id}: ${clean(name).slice(0, 150)}${detail === undefined ? "" : " :: " + clean(JSON.stringify(detail)).slice(0, 260)}`); };
  return { check, results };
}

// ---- the page --------------------------------------------------------------------------------------------------------------------------------------------
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const blocksSection = (page) => inspector(page).getByTestId("blocks-section");
function tools(page) {
  const t = {
    layers: null,
    row: (name) => t.layers.locator(`li[data-layer-name="${name}"]`),
    async open() { t.layers = await openPanel(page, "layer-panel"); return t.layers; },
    async add(name) { await typeInto(page, t.layers.getByLabel("New layer name"), name); await press(page, t.layers.getByRole("button", { name: "Add layer", exact: true })); },
    async toggle(verb, name) { await press(page, t.layers.getByRole("button", { name: `${verb} layer ${name}`, exact: true })); },
    async drawOn(name) { await t.open(); await t.row(name).getByLabel(`Draw on layer ${name}`).check(); await page.waitForTimeout(300); },
    async moveSelectionTo(name) { await t.open(); await t.layers.getByLabel("Move selection to layer").selectOption({ label: name }); await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true })); },
    state: async (name) => { const r = t.row(name); return { hidden: await r.getAttribute("data-hidden"), locked: await r.getAttribute("data-locked"), text: flatText(await r.innerText()) }; },
    async scrollToPlan() { await chooseTool(page, "Fit"); await page.waitForTimeout(400); await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    async reopen() {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
      await t.open();
    },
    inspectorField: async (label, text, { enter = false } = {}) => { const f = inspector(page).getByLabel(label, { exact: true }); await typeInto(page, f, text); await page.keyboard.press(enter ? "Enter" : "Tab"); await page.waitForTimeout(500); },
    draftingInspector: () => page.getByTestId("drafting-inspector"),
    async setPoint(label, x, y) { for (const [axis, value] of [["X", x], ["Y", y]]) { await typeInto(page, t.draftingInspector().getByLabel(`${label} ${axis} mm`, { exact: true }), String(value)); await page.keyboard.press("Tab"); await page.waitForTimeout(450); } },
    async drawLine([a, b]) { await chooseTool(page, "Line"); await clickPlan(page, a); await clickPlan(page, b); },
    async drawCircle([c, e]) { await chooseTool(page, "Circle"); await clickPlan(page, c); await clickPlan(page, e); },
    async importFile(file, { confirm = true, shotName, vp } = {}) {
      await page.locator(".arch-file-button", { hasText: "Import DXF" }).locator('input[type="file"]').setInputFiles(file);
      await page.waitForTimeout(1800);
      const button = page.getByRole("button", { name: "Confirm design change" });
      const shown = (await button.count()) > 0;
      let dialog = "";
      if (shown) {
        const box = button.locator("xpath=ancestor::*[@role='dialog' or @role='alertdialog' or self::dialog][1]");
        dialog = flatText(await (await box.count() ? box : page.locator("body")).first().innerText());
        if (shotName) await shot(page, vp, shotName, "the import preview before it is confirmed");
        await page.getByRole(confirm ? "button" : "button", { name: confirm ? "Confirm design change" : "Cancel change" }).click(); await page.waitForTimeout(1800);
      }
      const saved = (await page.locator(".arch-saved").count()) ? flatText(await page.locator(".arch-saved").innerText()) : "";
      return { shown, dialog, saved, alerts: await alerts(page) };
    },
  };
  return t;
}

// ---- the journey -------------------------------------------------------------------------------------------------------------------------------------------
const POLY = [[500.5, -1100.25], [3500, -1100.25], [3500, -400.5], [500.5, -400.5]];
const CLICKED = [[500, -700], [1500, -1300], [2800, -300], [4200, -1250], [5600, -350], [7000, -1100]];
const CPS = [[12000, 2500], [13000, 1700], [14300, 2900], [15700, 1800], [17100, 2800], [18500, 2000]];
const FILLET_LINES = [[[3900, -1500], [5200, -1500]], [[5200, -1500], [5200, -900]]];
const CIRCLE_PTS = [[6000, -900], [6500, -900]];
const BLOCK_SHAPES = { l1: [[7600, -1200], [8600, -1200]], l2: [[7600, -1200], [7600, -400]], c: [[8100, -800], [8300, -800]], lasso: [[7000, -1500], [9000, -300]] };

async function exportPhase({ page, vp, check, keepFile, t, shared }) {
  await t.open();
  // the untouched demonstration's own export: what General must still hold at the end
  const demo = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
  const demoPath = keepFile("architect-design-demonstration.dxf", readFileSync(demo.path), "the DXF of the demonstration design before anything was added (one LEVEL_Ground layer)");
  const summary = python("read_i01_export.py", ["--summary", demoPath]);
  const demoSummary = summary.status === 0 ? JSON.parse(summary.out.trim().split("\n").at(-1)) : null;
  check("b-demo-read", "the untouched demonstration's export is read by ezdxf with 0 audit errors", demoSummary && demoSummary.auditErrors === 0 && demoSummary.total > 100, demoSummary);
  // the layers
  for (const name of ["Drafting", "Existing", "Proposed"]) await t.add(name);
  let p = await storedProject(page);
  check("b-layers-made", "the layer table is General, Drafting, Existing, Proposed", p.drawingLayers.map((l) => l.name).join(",") === "General,Drafting,Existing,Proposed", p.drawingLayers.map((l) => l.name));
  // Drafting: a circle, two lines and the arc a fillet makes between them
  await t.drawOn("Drafting");
  await t.drawCircle(CIRCLE_PTS);
  await t.drawLine(FILLET_LINES[0]); await t.drawLine(FILLET_LINES[1]);
  p = await storedProject(page);
  const [first, second] = p.lines;
  await chooseTool(page, "Select");
  await clickPlan(page, [4550, -1500]);
  check("b-line-selected", "a click on the first line selects it", /^Selected: 1 reference line$/.test(await selectionText(page)), await selectionText(page));
  const modify = page.locator("details", { has: page.locator("summary", { hasText: "Precision modify" }) }).first();
  if (!(await modify.evaluate((el) => el.open))) { await modify.locator("summary").click(); await page.waitForTimeout(300); }
  await modify.getByLabel("Boundary / mirror axis", { exact: true }).selectOption(second.id);
  await typeInto(page, modify.getByLabel("Offset / fillet radius mm"), "300"); await page.keyboard.press("Tab"); await page.waitForTimeout(400);
  await press(page, modify.getByRole("button", { name: "fillet", exact: true }));
  // Existing: a closed polyline with exact vertices
  await t.drawOn("Existing");
  await chooseTool(page, "Polyline");
  for (const pt of [[500, -1100], [3500, -1100], [3500, -400], [500, -400]]) await clickPlan(page, pt);
  await press(page, page.getByRole("button", { name: /^Close polyline/ }));
  for (const [i, [x, y]] of POLY.entries()) await t.setPoint(`Point ${i + 1}`, x, y);
  // Proposed: a block made from drawn shapes, then a second instance, turned and scaled
  await t.drawOn("Proposed");
  await t.drawLine(BLOCK_SHAPES.l1); await t.drawLine(BLOCK_SHAPES.l2); await t.drawCircle(BLOCK_SHAPES.c);
  await chooseTool(page, "Select"); await dragPlan(page, BLOCK_SHAPES.lasso[0], BLOCK_SHAPES.lasso[1]);
  check("b-shapes-selected", "a window drag takes the two lines and the circle of the block's shapes and nothing else", /^Selected: 2 reference lines, 1 reference circle$/.test(await selectionText(page)), await selectionText(page));
  await t.inspectorField("Block name", "Tick"); await t.inspectorField("Base point X mm", "7600"); await t.inspectorField("Base point Y mm", "-1200"); await t.inspectorField("Attributes", "NO=1");
  const keepBox = inspector(page).getByLabel("Keep the original shapes", { exact: true }); if (await keepBox.isChecked()) await keepBox.setChecked(false);
  await press(page, inspector(page).getByRole("button", { name: "Make block", exact: true }));
  await t.inspectorField("Attribute NO", "A-7", { enter: true });
  await t.inspectorField("Insert at X mm", "12000"); await t.inspectorField("Insert at Y mm", "-3000"); await t.inspectorField("Insert turn degrees", "90"); await t.inspectorField("Insert scale", "2");
  await press(page, inspector(page).getByRole("button", { name: "Insert block Tick", exact: true }));
  await t.inspectorField("Attribute NO", "B-2", { enter: true });
  p = await storedProject(page);
  const second_instance = p.blockInstances.at(-1);
  if (layerNameOf(p, second_instance) !== "Proposed") await t.moveSelectionTo("Proposed");
  // Notes: typed into the Notes panel; each is selected when added and moved to its layer
  const notes = await openPanel(page, "notes-panel");
  const addNote = async (text, place, layerName) => {
    await inspector(page).getByRole("button", { name: "Clear selection", exact: true }).click().catch(() => {}); await page.waitForTimeout(300);
    await typeInto(page, notes.getByLabel("Note text", { exact: true }), text); await typeInto(page, notes.getByLabel("Note place", { exact: true }), place); await typeInto(page, notes.getByLabel("Note letter height", { exact: true }), "4");
    await press(page, notes.getByRole("button", { name: "Add note", exact: true }));
    const q = await storedProject(page), added = q.placedNotes.at(-1);
    if (layerNameOf(q, added) !== layerName) await t.moveSelectionTo(layerName);
  };
  await addNote("EXISTING WALL", "1500,-1800", "Existing");
  await addNote("NEW STORE", "7600,-1800", "Proposed");
  // Drafting again: a spline, typed to exact control points and a tolerance
  await t.drawOn("Drafting");
  await chooseTool(page, "Spline");
  for (const pt of CLICKED) await clickPlan(page, pt);
  await page.keyboard.press("Enter"); await page.waitForTimeout(600);
  for (const [i, [x, y]] of CPS.entries()) await t.setPoint(`Control point ${i + 1}`, x, y);
  await typeInto(page, t.draftingInspector().getByLabel(/^Tolerance mm/), "0.25"); await press(page, t.draftingInspector().getByRole("button", { name: "Set tolerance", exact: true }));
  // States: Proposed locked, Existing hidden
  await t.open();
  await t.toggle("Lock", "Proposed"); await t.toggle("Hide", "Existing");
  p = await storedProject(page);
  shared.designAtExport = p;
  const where = (key) => (p[key] ?? []).map((o) => layerNameOf(p, o));
  check("b-membership", "each object is on the layer meant for it in the saved design: polyline and note 1 on Existing; spline, circle, arc and two lines on Drafting; both block instances and note 2 on Proposed", JSON.stringify([where("polylines"), where("splines"), where("circles"), where("arcs"), where("lines"), where("blockInstances"), where("placedNotes")]) === JSON.stringify([["Existing"], ["Drafting"], ["Drafting"], ["Drafting"], ["Drafting", "Drafting"], ["Proposed", "Proposed"], ["Existing", "Proposed"]]), [where("polylines"), where("splines"), where("circles"), where("arcs"), where("lines"), where("blockInstances"), where("placedNotes")]);
  check("b-demo-objects-stay", "none of the demonstration's own walls, slabs, roofs, grids, room tags or free dimensions was moved off General", OTHER_KEYS.every((k) => (p[k] ?? []).every((o) => layerNameOf(p, o) === "General")));
  check("b-states", "Existing is hidden and Proposed locked in the design; Drafting and General are neither", p.drawingLayers.map((l) => `${l.name}:${l.visible ? "shown" : "hidden"}:${l.locked ? "locked" : "open"}`).join(",") === "General:shown:open,Drafting:shown:open,Existing:hidden:open,Proposed:shown:locked", p.drawingLayers.map((l) => [l.name, l.visible, l.locked]));
  check("b-values", "the values the reader will be held to are as typed: the polyline's four points, the spline's six control points and tolerance 0.25, the block attributes A-7 and B-2, the block instance turned 90 and scaled 2", JSON.stringify(p.polylines[0].points) === JSON.stringify(POLY) && JSON.stringify(p.splines[0].controlPoints) === JSON.stringify(CPS) && p.splines[0].tolerance === 0.25 && p.blockInstances[0].values.NO === "A-7" && p.blockInstances[1].values.NO === "B-2" && p.blockInstances[1].rotation === 90 && p.blockInstances[1].scale === 2, { rotation: p.blockInstances.map((i) => [i.rotation, i.scale]) });
  const drawn = await drawnIds(page);
  check("b-hidden-not-drawn", "the plan draws the spline, circle, arc and block but nothing of the polyline or its note on the hidden layer Existing (the file still holds them)", drawn.includes(p.splines[0].id) && drawn.includes(p.circles[0].id) && drawn.includes(p.arcs[0].id) && !drawn.includes(p.polylines[0].id) && !drawn.includes(p.placedNotes[0].id), { polyline: drawn.includes(p.polylines[0].id), note: drawn.includes(p.placedNotes[0].id) });
  await t.open(); await t.layers.scrollIntoViewIfNeeded();
  await shot(page, vp, "01-layers-panel.png", "the Layers panel: General, Drafting, Existing (hidden) and Proposed (locked) with what each holds");
  await t.scrollToPlan();
  await shot(page, vp, "02-plan-hidden-not-drawn.png", "the plan: the polyline and the note on the hidden layer are not drawn");
  // the export, by a real click
  const exported = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
  const exportedPath = keepFile("architect-design-i01.dxf", readFileSync(exported.path), "the DXF of the layered design");
  shared.exportedText = exported.text; shared.exportedPath = exportedPath;
  check("b-export-download", "Export DXF, clicked, downloads a file named architect-design.dxf", exported.name === "architect-design.dxf" && exported.text.length > 5000, { name: exported.name, bytes: exported.text.length });
  await page.locator("footer.arch-exchange").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await shot(page, vp, "03-export-done.png", "the CAD exchange footer after Export DXF", { inRed: true });
  // the independent read
  const want = expectedExport(p, demoSummary?.counts ?? {});
  const wantPath = keepFile("expected-export.json", JSON.stringify(want, null, 2) + "\n", "what the exported file must hold, computed from the saved design");
  const readOut = join(packageDir, runsDir, vp.name, "reader-export.json");
  const read = python("read_i01_export.py", [exportedPath, wantPath, readOut]);
  let result = null;
  try { result = JSON.parse(readFileSync(readOut, "utf8")); } catch { /* the reader failed to start */ }
  evidence.exports.push({ file: `${runsDir}/${vp.name}/reader-export.json`, what: "the reader's own record of every check", exit: read.status });
  check("r-ran", "the independent reader ran to the end", Boolean(result), read.err);
  for (const c of result?.checks ?? []) check("r-" + c.id, "ezdxf: " + c.name, c.ok, c.ok ? undefined : c.detail);
  if (!red) check("r-all", "the reader's exit status is 0 (every check held)", read.status === 0, read.status);
  shared.want = want;
}

async function tamperPhase({ page, vp, check, keepFile, t, shared }) {
  // One coordinate of the exported polyline 0.1 mm out: the embedded design no longer matches the drawing.
  const re = /(\n0\nLWPOLYLINE\n100\nAcDbEntity\n8\nExisting\n100\nAcDbPolyline\n90\n4\n70\n1\n38\n[^\n]*\n10\n)500\.5\n/;
  const matches = shared.exportedText.match(new RegExp(re.source, "g")) ?? [];
  check("t-one-place", "the polyline's first vertex is found exactly once in the exported file", matches.length === 1, matches.length);
  const tampered = shared.exportedText.replace(re, "$1500.6\n");
  const file = keepFile("architect-design-i01-tampered.dxf", Buffer.from(tampered), "the exported DXF with the polyline's first vertex 0.1 mm east");
  const got = await t.importFile(file, { shotName: "04-tampered-preview.png", vp });
  const q = await storedProject(page);
  check("t-app-notices", "importing the edited file says the design inside it no longer matches: \"DXF vectors changed: embedded design discarded\"", /DXF vectors changed: embedded design discarded/.test(got.saved) || /DXF vectors changed: embedded design discarded/.test(got.dialog), { saved: got.saved.slice(0, 200) });
  check("t-app-reads-edit", "and it reads the drawing as it is now: the polyline's first vertex is 500.6, not 500.5", (q.polylines ?? []).some((e) => Math.abs(e.points[0][0] - 500.6) < 1e-9 && Math.abs(e.points[0][1] + 1100.25) < 1e-9), (q.polylines ?? []).map((e) => e.points[0]));
}

async function foreignPhase({ page, vp, check, keepFile, t }) {
  const made = (kind) => {
    const dxf = join(packageDir, runsDir, vp.name, `foreign-${kind}.dxf`), json = join(packageDir, runsDir, vp.name, `foreign-${kind}-expected.json`);
    mkdirSync(join(dxf, ".."), { recursive: true });
    const r = python("make_foreign_dxf.py", [kind, dxf, json]);
    if (r.status !== 0) throw new Error("make_foreign_dxf.py " + kind + " failed: " + r.err);
    evidence.exports.push({ file: `${runsDir}/${vp.name}/foreign-${kind}.dxf`, bytes: readFileSync(dxf).length, sha256: sha256(readFileSync(dxf)), what: `the foreign DXF (${kind}) written by ezdxf` });
    evidence.exports.push({ file: `${runsDir}/${vp.name}/foreign-${kind}-expected.json`, what: `what X-Ray must make of it, computed by hand and by ezdxf` });
    return { dxf, expected: JSON.parse(readFileSync(json, "utf8")), text: readFileSync(dxf, "utf8") };
  };
  // ---- the main file: inches, layers, polylines, a line, a circle, an arc, text and an INSERT
  const f = made("main"), want = f.expected;
  check("f-authored-by-ezdxf", "the foreign file was written by ezdxf in inches ($INSUNITS 1), and the two ways of computing the expectation agree (by hand in inches times 25.4, and from the file read back with ezdxf's own unit factor)", /\$INSUNITS\s+70\s+1\s/.test(f.text) && Object.values(want.agree_by_hand_and_by_ezdxf).every(Boolean), want.agree_by_hand_and_by_ezdxf);
  await t.open();
  const got = await t.importFile(f.dxf, { shotName: "04-foreign-preview.png", vp });
  const p = await storedProject(page);
  check("f-imported", "the file is imported as reference geometry (the design is named Imported DXF reference geometry; no walls)", p.name === "Imported DXF reference geometry" && p.walls.length === 0, { name: p.name, walls: p.walls.length });
  const segs = p.lines.map((l) => [l.a, l.b]);
  const wantLines = [...want.by_hand.wall_lines, ...want.by_hand.dim_lines, ...want.by_hand.beam_lines, ...want.by_hand.zero_lines];
  check("f-line-count", "8 lines: the closed rectangle's 4 sides, the frozen layer's line, the open polyline's 2 sides and the layer 0 line", p.lines.length === want.line_count && want.line_count === 8, p.lines.length);
  check("f-lines-mm", "every line is where inches times 25.4 puts it, both ends, in millimetres with y turned (the plan's y points down)", sameSegments(segs, wantLines), segs.slice(0, 3));
  const circle = p.circles[0];
  check("f-circle-mm", "the circle: centre (304.8, -127) mm and radius 76.2 mm", p.circles.length === 1 && nearPt(circle.center, want.by_hand.circle.centre) && Math.abs(circle.radius - want.by_hand.circle.radius) < 1e-6, p.circles);
  const arc = p.arcs[0];
  const ap = (angle) => [arc.center[0] + arc.radius * Math.cos(angle), arc.center[1] + arc.radius * Math.sin(angle)];
  const TWO_PI = 2 * Math.PI, sweep = (((arc.endAngle - arc.startAngle) % TWO_PI) + TWO_PI) % TWO_PI, mid = ap(arc.startAngle + sweep / 2);
  const ends = [ap(arc.startAngle), ap(arc.endAngle)];
  check("f-arc-mm", "the arc: centre (127, -127) mm, radius 50.8 mm, its two ends and its middle where a CAD puts the 30-to-120 degree arc (ends (171.0, -152.4) and (101.6, -171.0))", p.arcs.length === 1 && !arc.clockwise && nearPt(arc.center, want.by_hand.arc.centre) && Math.abs(arc.radius - want.by_hand.arc.radius) < 1e-6 && ((nearPt(ends[0], want.by_hand.arc.end_a) && nearPt(ends[1], want.by_hand.arc.end_b)) || (nearPt(ends[0], want.by_hand.arc.end_b) && nearPt(ends[1], want.by_hand.arc.end_a))) && nearPt(mid, want.by_hand.arc.mid), { arc, ends, mid });
  const def = (p.blockDefinitions ?? [])[0], inst = (p.blockInstances ?? [])[0];
  const wantMembers = want.by_hand.insert.members;
  check("f-block-def-mm", "the block BOLT: one line (0, 0) to (25.4, 0) mm and one circle at (12.7, -12.7) mm radius 6.35 mm, measured from the block's base point", p.blockDefinitions?.length === 1 && def.name === "BOLT" && def.members.filter((m) => m.kind === "line").length === 1 && def.members.filter((m) => m.kind === "circle").length === 1 && sameSegments(def.members.filter((m) => m.kind === "line").map((m) => [m.a, m.b]), [wantMembers.line]) && nearPt(def.members.find((m) => m.kind === "circle").center, wantMembers.circle.centre) && Math.abs(def.members.find((m) => m.kind === "circle").radius - wantMembers.circle.radius) < 1e-6, def);
  const placed = def && inst ? place(def, inst) : { lines: [], circles: [] };
  check("f-block-placed-mm", "the INSERT (at (381, -304.8) mm, scale 2, turned 90 degrees): its shapes are where a CAD places them, to 1e-6 mm (the line ends at (381, -355.6) mm, the circle at (355.6, -330.2) mm radius 12.7 mm)", p.blockInstances?.length === 1 && nearPt(inst.at, want.by_hand.insert.at) && inst.scale === 2 && sameSegments(placed.lines, [want.by_hand.insert.placed.line]) && placed.circles.length === 1 && nearPt(placed.circles[0].centre, want.by_hand.insert.placed.circle.centre) && Math.abs(placed.circles[0].radius - want.by_hand.insert.placed.circle.radius) < 1e-6, { at: inst?.at, rotation: inst?.rotation, scale: inst?.scale, placed });
  const table = p.drawingLayers ?? [];
  check("f-layer-list", "the layers made are General, then A-WALL, A-DIM, S-BEAM, A-OFF, A-FURN in the file's table order, and none for A-TEXT (it holds nothing that is imported)", table.map((l) => l.name).join(",") === ["General", ...want.layers.map((l) => l.name)].join(","), table.map((l) => l.name));
  const by = (name) => table.find((l) => l.name === name);
  check("f-hidden-layers", "the frozen layer A-DIM and the switched-off layer A-OFF are hidden; the others are shown", want.layers.every((l) => by(l.name) && by(l.name).visible === !l.hidden) && by("General").visible === true && want.layers.filter((l) => l.hidden).map((l) => l.name).join(",") === "A-DIM,A-OFF", table.map((l) => [l.name, l.visible]));
  check("f-locked-layers", "the locked layer S-BEAM is locked; the others are not", want.layers.every((l) => by(l.name) && by(l.name).locked === l.locked) && by("General").locked === false && want.layers.filter((l) => l.locked).map((l) => l.name).join(",") === "S-BEAM", table.map((l) => [l.name, l.locked]));
  const lines = (names) => p.lines.filter((l) => names.includes(layerNameOf(p, l))).length;
  const membership = { "A-WALL": lines(["A-WALL"]), "A-DIM": lines(["A-DIM"]), "S-BEAM": lines(["S-BEAM"]), General: lines(["General"]), circle: layerNameOf(p, circle), arc: layerNameOf(p, arc), insert: layerNameOf(p, inst ?? {}) };
  check("f-membership", "each object is on the layer of its DXF layer's name: A-WALL 4 lines, A-DIM 1, S-BEAM 2, layer 0 (General) 1; the circle on A-OFF; the arc and the INSERT on A-FURN", JSON.stringify(membership) === JSON.stringify({ "A-WALL": 4, "A-DIM": 1, "S-BEAM": 2, General: 1, circle: "A-OFF", arc: "A-FURN", insert: "A-FURN" }), membership);
  check("f-text-skipped", "the TEXT is not imported and the import says so: no note, no room tag, no layer A-TEXT; \"TEXT entities are not editable reference geometry and were skipped.\"", (p.placedNotes ?? []).length === 0 && (p.roomTags ?? []).length === 0 && !by("A-TEXT") && /TEXT entities are not editable reference geometry and were skipped\./.test(got.saved), { saved: got.saved });
  check("f-warning-hidden", "the import names the hidden layers: \"Layers frozen or switched off in the file are hidden here: A-DIM, A-OFF.\"", /Layers frozen or switched off in the file are hidden here: A-DIM, A-OFF\./.test(got.saved), got.saved);
  check("f-warning-locked", "the import names the locked layer: \"Layers locked in the file are locked here: S-BEAM.\"", /Layers locked in the file are locked here: S-BEAM\./.test(got.saved), got.saved);
  check("f-references-sentence", "and says the vectors are references: \"External CAD vectors are references, not inferred wall assemblies.\"", /External CAD vectors are references, not inferred wall assemblies\./.test(got.saved), got.saved);
  await t.open(); await t.layers.scrollIntoViewIfNeeded();
  await shot(page, vp, "05-foreign-imported-layers.png", "the Layers panel after the foreign DXF is imported: the layers of the file with A-DIM and A-OFF hidden and S-BEAM locked", { inRed: true });
  await page.locator(".arch-saved").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
  await shot(page, vp, "06-foreign-notice.png", "the workspace heading after the foreign import: the notice under the title carries the import's sentences (text skipped, block read, hidden and locked layers named, references not walls); the 508 mm drawing is a speck on the plan sized for a house (the preview in 04-foreign-preview.png shows it large)");
  if (red) return;
  // ---- reload: the layers and their states are still there
  const before = JSON.stringify({ layers: p.drawingLayers, lines: p.lines.map((l) => [l.a, l.b, l.layerId]) });
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await t.reopen();
  const r = await storedProject(page);
  check("f-reload-keeps", "after a reload the saved design still has the same layers, states and lines, and the panel shows A-DIM and A-OFF hidden and S-BEAM locked", JSON.stringify({ layers: r.drawingLayers, lines: r.lines.map((l) => [l.a, l.b, l.layerId]) }) === before && (await t.state("A-DIM")).hidden === "true" && (await t.state("A-OFF")).hidden === "true" && (await t.state("S-BEAM")).locked === "true" && (await t.state("A-WALL")).hidden === "false", [await t.state("A-DIM"), await t.state("S-BEAM")]);
  await t.layers.scrollIntoViewIfNeeded();
  await shot(page, vp, "07-after-reload.png", "the Layers panel after a reload: the imported layers and their states are kept");
}

async function edgePhase({ page, vp, check, t }) {
  const made = (kind) => {
    const dxf = join(packageDir, runsDir, vp.name, `foreign-${kind}.dxf`), json = join(packageDir, runsDir, vp.name, `foreign-${kind}-expected.json`);
    const r = python("make_foreign_dxf.py", [kind, dxf, json]);
    if (r.status !== 0) throw new Error("make_foreign_dxf.py " + kind + " failed: " + r.err);
    evidence.exports.push({ file: `${runsDir}/${vp.name}/foreign-${kind}.dxf`, bytes: readFileSync(dxf).length, sha256: sha256(readFileSync(dxf)), what: `the edge DXF (${kind}) written by ezdxf` });
    return { dxf, expected: JSON.parse(readFileSync(json, "utf8")) };
  };
  const revision = (await storedProject(page)).revision;
  // empty: a file that declares no units, and a file with nothing that can be imported
  const noUnits = made("edge-no-units");
  const a = await t.importFile(noUnits.dxf);
  check("e-no-units-refused", "a DXF whose $INSUNITS is 0 (unitless) is refused with a sentence and the design is untouched", noUnits.expected.insunits === 0 && !a.shown && /DXF must declare millimetres, centimetres, metres, inches or feet \(\$INSUNITS\)\./.test(a.alerts) && (await storedProject(page)).revision === revision, a.alerts);
  await page.locator("[role=alert]").first().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await shot(page, vp, "08-no-units-refused.png", "the refusal of a DXF that declares no units");
  const textOnly = made("edge-text-only");
  const b = await t.importFile(textOnly.dxf);
  check("e-text-only-refused", "a DXF holding only a TEXT is refused: \"No supported reference geometry found.\" and the design is untouched", JSON.stringify(textOnly.expected.types) === JSON.stringify(["TEXT"]) && !b.shown && /No supported reference geometry found\./.test(b.alerts) && (await storedProject(page)).revision === revision, b.alerts);
  // huge and duplicate: a 69-character layer name, and one layer named in two cases
  const names = made("edge-names");
  const c = await t.importFile(names.dxf);
  const q = await storedProject(page), table = q.drawingLayers ?? [];
  const ex = names.expected;
  check("e-long-name-shortened", "a 69-character layer name is kept to 60 characters and the import says so", ex.long_name_length === 69 && table.some((l) => l.name === ex.shortened_to && l.name.length === 60) && /Layer names are at most 60 characters, so these were shortened:/.test(c.saved), { names: table.map((l) => l.name.length), saved: c.saved.slice(0, 160) });
  check("e-case-one-layer", "objects on \"Walls\" and \"WALLS\" share one layer: General, the long layer, Walls (no WALLS), and Walls holds 2 lines", table.map((l) => l.name).join("|") === ["General", ...ex.layers].join("|") && q.lines.filter((l) => layerNameOf(q, l) === "Walls").length === ex.walls_lines && q.lines.length === ex.line_count, { layers: table.map((l) => l.name.slice(0, 20)), walls: q.lines.filter((l) => layerNameOf(q, l) === "Walls").length });
  await t.open(); await t.layers.scrollIntoViewIfNeeded();
  await shot(page, vp, "09-edge-names-layers.png", "the Layers panel after the file with a 69-character layer name and Walls/WALLS is imported");
}

// ---- the run --------------------------------------------------------------------------------------------------------------------------------------------------
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim();
async function withBreak(body) {
  if (!red) return body();
  const b = BREAKS[variant];
  const tracked = git(["status", "--porcelain", "--untracked-files=no"]);
  if (tracked) throw new Error("refusing to start: tracked files are modified:\n" + tracked);
  const originals = b.edits.map((e) => ({ ...e, path: join(repoRoot, e.file), bytes: readFileSync(join(repoRoot, e.file)) }));
  for (const o of originals) { const text = o.bytes.toString("utf8"), n = text.split(o.from).length - 1; if (n !== 1) throw new Error(`${variant}: the break must match exactly once in ${o.file}, found ${n}`); }
  evidence.break = { variant, what: b.what, edits: b.edits.map((e) => ({ file: e.file, from: e.from, to: e.to })), mustFail: b.mustFail, sha256Before: Object.fromEntries(originals.map((o) => [o.file, sha256(o.bytes)])) };
  try {
    for (const o of originals) writeFileSync(o.path, o.bytes.toString("utf8").replace(o.from, () => o.to));
    evidence.break.diffWhileBroken = git(["diff", "--stat", "--", "src"]);
    await new Promise((r) => setTimeout(r, 4000)); // the dev server reloads the module
    return await body();
  } finally {
    for (const o of originals) writeFileSync(o.path, o.bytes);
    evidence.break.sha256After = Object.fromEntries(originals.map((o) => [o.file, sha256(readFileSync(o.path))]));
    evidence.break.restoredByteForByte = originals.every((o) => sha256(readFileSync(o.path)) === sha256(o.bytes));
    evidence.break.diffAfterRestore = git(["diff", "--stat", "--", "src"]);
    await new Promise((r) => setTimeout(r, 3000));
  }
}

const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  await withBreak(async () => {
    for (const vp of viewports) {
      const run = { name: vp.name, viewport: vp, phases: PHASES };
      evidence.runs.push(run);
      const errors = [];
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      const { check, results } = recorder(run);
      const t = tools(page), shared = {};
      const keepFile = (name, bytes, what) => keep(vp, name, bytes, what);
      try {
        await openDesignWorkspace(page);
        if (PHASES.includes("export")) await exportPhase({ page, vp, check, keepFile, t, shared });
        if (PHASES.includes("tamper")) await tamperPhase({ page, vp, check, keepFile, t, shared });
        if (PHASES.includes("foreign")) await foreignPhase({ page, vp, check, keepFile, t });
        if (PHASES.includes("edge")) await edgePhase({ page, vp, check, t });
      } catch (e) {
        if (process.env.JOURNEY_DEBUG) console.log(e.stack);
        check("run-to-end", `the journey ran to its end (${clean(e.message).split("\n")[0].slice(0, 200)})`, false);
      }
      run.checks = results; run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${clean(e)}`));
      const failed = results.filter((r) => !r.ok);
      run.failedIds = failed.map((r) => r.id);
      console.log(`${red ? "RED  " : failed.length ? "FAIL " : "ok   "}${vp.name}: ${results.length - failed.length}/${results.length} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
      await context.close();
    }
  });
  if (red) {
    const want = [...BREAKS[variant].mustFail].sort();
    for (const run of evidence.runs) {
      const got = [...run.failedIds].sort();
      run.redMatches = JSON.stringify(got) === JSON.stringify(want);
      if (!run.redMatches) console.log(`  ${run.name}: UNEXPECTED. missing red: ${want.filter((i) => !got.includes(i)).join(", ") || "-"}; extra red: ${got.filter((i) => !want.includes(i)).join(", ") || "-"}`);
    }
    if (!evidence.runs.every((r) => r.redMatches)) throw new Error("the checks that failed are not exactly the ones named");
    if (!evidence.break.restoredByteForByte || evidence.break.diffAfterRestore) throw new Error("the source was not restored");
  } else {
    const failedAll = evidence.checks.filter((c) => !c.ok);
    if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
    evidence.source.changesAfterRun = git(["status", "--porcelain", "--", "src"]);
    if (evidence.source.changesAfterRun) throw new Error("source changed during the green run");
  }
} catch (e) { failure = e; }
await browser.close();
evidence.redResult = red ? (failure ? "UNEXPECTED" : "EXPECTED-RED-CONFIRMED") : undefined;
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "EXPECTED-RED-CONFIRMED " + variant : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
