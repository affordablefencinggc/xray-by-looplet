// Codex A review findings 15, 16 and 17 (review-2026-10-29/codex-t2.md), browser journey. Three scenarios, each in its own browser context from the loaded demonstration design, driven with real clicks,
// typing and file choices:
//   layers      (15) the finding's DXF: three layers whose names agree in their first 60 characters (A shown, B frozen, C locked), one line on each, imported through Import DXF: three layers in the
//               Layers panel, each line on its own, B's hidden and not drawn, C's locked, A's drawn; names at most 60 characters and kept apart (A keeps its first 60, B and C end _2 and _3)
//   spline      (16) the finding's cubic at a thousandth of its size (1000 mm long, 1.016 mm from its chord at most) in a DXF SPLINE, imported: the lines the design draws for it stay within the import
//               tolerance of 1 mm of the true curve, computed here, and run from its start to its end. DERIVED COPY 2026-11-07: the file now writes the same curve as a DEGREE-4 SPLINE (not X-Ray's own form), because
//               since 2026-10-31 (C-02) a clamped uniform cubic is read as ONE spline object and only any other SPLINE as straight pieces; the same cubic in X-Ray's own form is imported as well and read as a spline
//   consistency (17) Wall 2 on a layer Existing that is hidden when the drawing set is issued, shown since: Checks > Evidence & exports counts the layer shown differently; with the layer table
//               taken out of the saved issue (as a wave-28 issue has it) the check says the drawing layers were not measured, in a note, and never that the sheets still show the model
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node review.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node review.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against each of its deliberate breaks (restored afterwards): each must fail a check
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, importDxf, marksOf, openPanel, plan, press, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["layers", "spline", "consistency"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "review.red.json" : "review.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "dxfLayers.ts", A + "draftingCurves.ts", "src/studio/consistency.ts", A + "exchange.ts", A + "dxfCurves.ts", "src/studio/ConsistencyPanel.tsx"];

/** One break per rule the scenario proves (each text must match exactly once; the file is put back afterwards): the scenario must then fail a check. */
const BREAKS = {
  layers: [
    { file: A + "dxfLayers.ts", from: "if (!first.has(keyOf(raw))) first.set(keyOf(raw), raw.trim());", to: "if (!first.has(keyOf(shortName(raw)))) first.set(keyOf(shortName(raw)), raw.trim());", what: "layers are told apart by their shortened names (the finding)" },
    { file: A + "dxfLayers.ts", from: "const state = new Map(table.map((r) => [keyOf(r.name), r]));", to: "const state = new Map(table.map((r) => [keyOf(shortName(r.name)), r]));", what: "a layer's frozen and locked states are looked up by its shortened name" },
  ],
  spline: [
    { file: "src/studio/architect/dxfCurves.ts", from: "export function readSplineObject(e: ParsedSpline & { closed?: boolean; periodic?: boolean }, factor: number, fileTolerance: number | undefined): { controlPoints: Point[]; tolerance: number } | null {", to: "export function readSplineObject(e: ParsedSpline & { closed?: boolean; periodic?: boolean }, factor: number, fileTolerance: number | undefined): { controlPoints: Point[]; tolerance: number } | null { return null;", what: "X-Ray's own spline form is no longer read as a spline object (readSplineObject reads nothing)" },
    { file: A + "draftingCurves.ts", from: "control.every((q) => toSegment(q, a, b) <= tolerance)", to: "[at(u0 + (u1 - u0) / 4), at((u0 + u1) / 2), at(u1 - (u1 - u0) / 4)].every((q) => toSegment(q, a, b) <= tolerance)", what: "a piece is accepted on three sample points (the finding)" },
  ],
  consistency: [
    { file: "src/studio/consistency.ts", from: "layersUnmeasured = !then.drawingLayers && LAYERED.some(", to: "layersUnmeasured = false && LAYERED.some(", what: "a missing layer table is not noticed (the finding)" },
    { file: "src/studio/consistency.ts", from: '...(layersUnmeasured ? [{ code: "issue-layers-not-measured"', to: '...(false ? [{ code: "issue-layers-not-measured"', what: "the note that the layers were not measured is not given" },
  ],
};

const evidence = makeEvidence({ schema: "xray.review-findings-15-17.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
};

// ---- the files and the arithmetic, written out here --------------------------------------------------------------------------------------------
const asDxf = (layers, entities) =>
  ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", "0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LAYER", "70", String(layers.length),
    ...layers.flatMap((l) => ["0", "LAYER", "2", l.name, "70", String(l.flags ?? 0), "62", "7", "6", "CONTINUOUS"]), "0", "ENDTAB", "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES", ...entities, "0", "ENDSEC", "0", "EOF", ""].join("\n");
const lineOn = (layer, x) => ["0", "LINE", "8", layer, "10", String(x), "20", "0", "11", String(x + 1000), "21", "0"].join("\n");
const X60 = "X".repeat(60), LAYER_A = X60 + "A", LAYER_B = X60 + "B", LAYER_C = X60 + "C";
const NAME_B = "X".repeat(58) + "_2", NAME_C = "X".repeat(58) + "_3";
/** The finding's cubic, x = 1,000,000 t and y = 2112 t (1 - t) (t - 1/2), at a thousandth of its size: 1000 mm long, at most 1.016 mm from its chord, against the import tolerance of 1 mm. */
const SPLINE_FILE = [[0, 0], [1000 / 3, -3.52], [2000 / 3, 3.52], [1000, 0]];
/** The same curve as a degree-4 B-spline: the cubic's Bezier points raised one degree (Q0 = P0, Qi = i/4 P(i-1) + (1 - i/4) Pi, Q4 = P3), knots 0 0 0 0 0 1 1 1 1 1. Not X-Ray's own form, so the import reads it as straight pieces. */
const ELEVATED = [0, 1, 2, 3, 4].map((i) => [0, 1].map((k) => (i === 0 ? SPLINE_FILE[0][k] : i === 4 ? SPLINE_FILE[3][k] : (i / 4) * SPLINE_FILE[i - 1][k] + (1 - i / 4) * SPLINE_FILE[i][k])));
const splineDxf = (form = "elevated") => asDxf([{ name: "0" }], [["0", "SPLINE", "8", "0", "100", "AcDbSpline", "70", "8", ...(form === "own" ? ["71", "3", "72", "8", "73", "4"] : ["71", "4", "72", "10", "73", "5"]),
  ...(form === "own" ? [0, 0, 0, 0, 1, 1, 1, 1] : [0, 0, 0, 0, 0, 1, 1, 1, 1, 1]).flatMap((k) => ["40", String(k)]),
  ...(form === "own" ? SPLINE_FILE : ELEVATED).flatMap(([x, y]) => ["10", String(x), "20", String(y), "30", "0"])].join("\n")]);
/** The true curve in the design's coordinates (the design's y runs south, the file's north), as a cubic Bezier: the four control points of a clamped cubic with one span. */
const curveAt = (t) => { const p = SPLINE_FILE.map(([x, y]) => [x, -y]), u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1].map((k) => w.reduce((s, wi, i) => s + wi * p[i][k], 0)); };
const toSegment = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy, t = len2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / len2)) : 0; return Math.hypot(q[0] - (a[0] + t * dx), q[1] - (a[1] + t * dy)); };

// ---- the page ----------------------------------------------------------------------------------------------------------------------------------
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const sameXY = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
const evidencePanel = (page) => page.locator('section[aria-label="Drawing, model and quantity check"]');
const drawingsSection = (page) => evidencePanel(page).locator('[data-consistency-section="drawings"]');
const sheetPanel = (page) => page.locator("fieldset.arch-sheet-layout");

function tools(page) {
  const t = {
    layers: null,
    async start() { await openDesignWorkspace(page); },
    async stored() { return storedProject(page); },
    async notice() { return flat(await page.locator(".arch-saved").first().innerText().catch(() => "")); },
    async openLayers() { t.layers = await openPanel(page, "layer-panel"); return t.layers; },
    row: (name) => t.layers.locator(`li[data-layer-name="${name}"]`),
    async layerState(name) { const r = t.row(name); if (!(await r.count())) return null; return { hidden: await r.getAttribute("data-hidden"), locked: await r.getAttribute("data-locked") }; },
    async fit() { await chooseTool(page, "Fit"); await page.waitForTimeout(500); },
    async tab(name) { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1200); },
    async pick(id) {
      const tree = page.locator("details.arch-design-tree");
      if (!(await tree.evaluate((el) => el.open))) { await tree.locator("summary").scrollIntoViewIfNeeded(); await tree.locator("summary").click(); await page.waitForTimeout(300); }
      await press(page, tree.locator(`button[data-id="${id}"]`)); await page.waitForTimeout(400);
    },
    /** The drawing set issued from the Drawing sheets tab: review, confirm, a real download, then the page says it is issued (as the Q-07 journey issues it). */
    async issue(purpose) {
      const panel = sheetPanel(page), details = panel.locator("details.arch-issue-set");
      if (!(await details.evaluate((d) => d.open))) await details.locator("summary").click();
      const box = details.locator("ol.arch-issue-list li input[type=checkbox]").first();
      if (!(await box.isChecked())) await box.check();
      await details.getByLabel("Issue purpose", { exact: true }).fill(purpose);
      await details.getByRole("button", { name: "Review issue", exact: true }).click();
      const review = details.locator("[aria-label='Review drawing issue']"); await review.waitFor();
      await Promise.all([page.waitForEvent("download"), review.getByRole("button", { name: /^Confirm|^Issue|Export/ }).first().click()]);
      await panel.locator("[role=status]", { hasText: /Issued \d+ sheets? with an issue register\./ }).waitFor();
      await page.waitForTimeout(500);
    },
    async openEvidence() {
      await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
      await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click();
      await evidencePanel(page).locator("[data-consistency-headline]").waitFor({ timeout: 20000 }); await page.waitForTimeout(800);
    },
    async backToDesign() {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
    },
    /** Take the layer table out of the saved design's issues, as an issue made in wave 28 has it, and load the page again from what is saved. */
    async forgetLayerTables() {
      const removed = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)), project = JSON.parse(localStorage.getItem(key));
        let n = 0;
        for (const issue of project.issues ?? []) if (issue.snapshot?.drawingLayers) { delete issue.snapshot.drawingLayers; n++; }
        localStorage.setItem(key, JSON.stringify(project));
        return n;
      });
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
      await t.backToDesign();
      return removed;
    },
  };
  return t;
}

// ---- the scenarios ----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async layers({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    const file = asDxf([{ name: "0" }, { name: LAYER_A }, { name: LAYER_B, flags: 1 }, { name: LAYER_C, flags: 4 }], [lineOn(LAYER_A, 0), lineOn(LAYER_B, 2000), lineOn(LAYER_C, 4000)]);
    keepFile("finding-15-layers.dxf", Buffer.from(file), "the finding's file: three layers whose names agree in their first 60 characters (A shown, B frozen, C locked), one LINE on each");
    await importDxf(page, { name: "finding-15-layers.dxf", mimeType: "application/dxf", buffer: Buffer.from(file) });
    const notice = await t.notice();
    const q = await t.stored();
    const layerOf = (x) => { const line = q.lines.find((l) => l.a[0] === x); return line && (q.drawingLayers ?? []).find((l) => l.id === line.layerId); };
    const [a, b, c] = [layerOf(0), layerOf(2000), layerOf(4000)];
    check("the design holds General and three layers for the three long names, every name its own and at most 60 characters", q.drawingLayers?.length === 4 && new Set(q.drawingLayers.map((l) => l.name.toLowerCase())).size === 4 && q.drawingLayers.every((l) => l.name.length <= 60), q.drawingLayers?.map((l) => [l.name.length, l.name.slice(-3), l.visible, l.locked]));
    check("each line is on a layer of its own: A's line, B's line and C's line on three different layers", Boolean(a && b && c) && new Set([a.id, b.id, c.id]).size === 3, [a, b, c].map((l) => l?.name.slice(-3)));
    check("A keeps its first 60 characters; B and C, whose first 60 are A's, are named with _2 and _3 to fit", a?.name === X60 && b?.name === NAME_B && c?.name === NAME_C, [a, b, c].map((l) => l?.name.slice(-4)));
    check("B is hidden as it was frozen in the file, C is locked, A is shown and unlocked", a?.visible === true && a?.locked === false && b?.visible === false && b?.locked === false && c?.visible === true && c?.locked === true, [a, b, c].map((l) => l && [l.visible, l.locked]));
    await t.openLayers();
    const states = { a: await t.layerState(X60), b: await t.layerState(NAME_B), c: await t.layerState(NAME_C) };
    check("the Layers panel lists the three, B marked hidden and C locked, A neither", states.a?.hidden === "false" && states.a?.locked === "false" && states.b?.hidden === "true" && states.c?.locked === "true", states);
    const lineIds = [0, 2000, 4000].map((x) => q.lines.find((l) => l.a[0] === x)?.id);
    const marks = [await marksOf(page, lineIds[0]), await marksOf(page, lineIds[1]), await marksOf(page, lineIds[2])];
    check("the plan draws A's line and C's line and not B's, which is on a hidden layer", marks[0] > 0 && marks[1] === 0 && marks[2] > 0, marks);
    check("the import says which long names were shortened and what B became", /shortened/.test(notice) && notice.includes(LAYER_B) && notice.includes(`(now ${NAME_B})`), notice.slice(0, 300));
    await t.layers.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "01-layers-kept-apart.png", "the Layers panel after the finding's file is imported: General and three long-named layers, the second (_2) hidden and the third (_3) locked");
  },

  async spline({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    const file = splineDxf();
    keepFile("finding-16-spline.dxf", Buffer.from(file), "the finding's cubic at a thousandth of its size as one degree-4 SPLINE (the same curve; not X-Ray's own form): 1000 mm long, 1.016 mm from its chord at most");
    await importDxf(page, { name: "finding-16-spline.dxf", mimeType: "application/dxf", buffer: Buffer.from(file) });
    const q = await t.stored(), segments = q.lines.map((l) => [l.a, l.b]), saidFirst = await page.locator(".arch-saved").innerText();
    check("the spline is read as straight lines, more than two", segments.length > 2, segments.length);
    const ordered = segments.every((s, i) => i === 0 || sameXY(s[0], segments[i - 1][1]));
    check("the lines run end to end from the curve's start (0, 0) to its end (1000, 0)", ordered && sameXY(segments[0][0], [0, 0]) && sameXY(segments.at(-1)[1], [1000, 0]), { first: segments[0]?.[0], last: segments.at(-1)?.[1], ordered });
    let worst = 0, where = 0;
    for (let i = 0; i <= 20000; i++) { const tt = i / 20000, q2 = curveAt(tt), d = Math.min(...segments.map(([a, b]) => toSegment(q2, a, b))); if (d > worst) { worst = d; where = tt; } }
    check("everywhere along the true curve (20,001 points, computed here) the drawn lines are within the import tolerance of 1 mm", worst <= 1, { worstMm: Math.round(worst * 1e6) / 1e6, atT: where, lines: segments.length });
    const drawn = (await Promise.all(q.lines.map((l) => marksOf(page, l.id)))).filter((n) => n > 0).length;
    check("the plan draws every one of those lines", drawn === q.lines.length, { drawn, lines: q.lines.length });
    check("the import says the spline was read as straight segments within 1 mm of the curve, and does not say it was read as a spline of X-Ray's own form (DERIVED COPY check)", /Splines were read as straight segments within 1 mm of the curve/.test(saidFirst) && !/Splines in X-Ray's own form/.test(saidFirst), saidFirst.slice(0, 300));
    await t.fit();
    await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-spline-imported.png", "the imported spline drawn as its lines: at this scale a straight metre, the 1 mm bend is far below a pixel; the check above measures it");
    // DERIVED COPY: the same cubic in X-Ray's own form (degree 3, clamped uniform knots) is read as ONE spline object, with the sentence that says so and without the 'straight segments' sentence (which is only for other splines).
    const own = splineDxf("own");
    keepFile("finding-16-spline-own-form.dxf", Buffer.from(own), "the same cubic in X-Ray's own form: degree 3, clamped uniform knots, four control points");
    await importDxf(page, { name: "finding-16-spline-own-form.dxf", mimeType: "application/dxf", buffer: Buffer.from(own) });
    const r = await t.stored(), saidOwn = await page.locator(".arch-saved").innerText();
    check("the same cubic in X-Ray's own form is read as ONE spline object with its four control points (y turned) and no lines (DERIVED COPY check)", (r.splines ?? []).length === 1 && r.lines.length === 0 && r.splines[0].controlPoints.length === 4 && r.splines[0].controlPoints.every(([x, y], i) => Math.abs(x - SPLINE_FILE[i][0]) < 1e-9 && Math.abs(y + SPLINE_FILE[i][1]) < 1e-9), r.splines?.[0]);
    check("and the import says so, without the 'straight segments' sentence (DERIVED COPY check)", /Splines in X-Ray's own form \(a cubic with clamped uniform knots\) were read as splines with their control points/.test(saidOwn) && !/Splines were read as straight segments/.test(saidOwn), saidOwn.slice(0, 300));
  },

  async consistency({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    const start = await t.stored(), wall2 = start.walls[1];
    await t.openLayers();
    await typeInto(page, t.layers.getByLabel("New layer name"), "Existing");
    await press(page, t.layers.getByRole("button", { name: "Add layer", exact: true }));
    await t.pick(wall2.id);
    await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true }));
    await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true }));
    await press(page, t.layers.getByRole("button", { name: "Hide layer Existing", exact: true }));
    let p = await t.stored();
    const existing = p.drawingLayers?.find((l) => l.name === "Existing");
    check("set up with real clicks: a layer Existing holds Wall 2 and is hidden", Boolean(existing) && existing.visible === false && p.walls.find((w) => w.id === wall2.id)?.layerId === existing.id, existing);
    await t.tab("Drawing sheets");
    await t.issue("For tender");
    p = await t.stored();
    check("the drawing set is issued with Existing hidden, and the issue keeps the layer table", p.issues?.length === 1 && p.issues[0].snapshot?.drawingLayers?.some((l) => l.name === "Existing" && l.visible === false), p.issues?.length);
    await t.tab("Drawing studio");
    await t.openLayers();
    await press(page, t.layers.getByRole("button", { name: "Hide layer Existing", exact: true }));
    p = await t.stored();
    check("Existing is shown again since the issue", p.drawingLayers.find((l) => l.name === "Existing")?.visible === true);
    await t.openEvidence();
    let text = flat(await drawingsSection(page).innerText());
    check("the issue kept its table, so the check measures the layer: it differs, with one layer shown or hidden differently", /1 layer is shown or hidden differently\./.test(text) && (await drawingsSection(page).getAttribute("data-consistency-status")) === "differ", text.slice(0, 400));
    // The saved issue as a wave-28 issue has it: Wall 2 keeps its layer id, the layer table is not there.
    await t.backToDesign();
    const removed = await t.forgetLayerTables();
    const after = await t.stored();
    check("set up: the layer table is taken out of the saved issue (Wall 2 keeps its layer id in it) and the page is loaded again", removed === 1 && !after.issues[0].snapshot.drawingLayers && after.issues[0].snapshot.walls.find((w) => w.id === wall2.id)?.layerId === existing.id, removed);
    await t.openEvidence();
    text = flat(await drawingsSection(page).innerText());
    const note = evidencePanel(page).locator('[data-consistency-finding="issue-layers-not-measured"]');
    check("the check does not say the sheets still show the model (the issued sheet left Wall 2 out; the model shows it)", !/still shows? the model/.test(text), text.slice(0, 400));
    check("it says it matches only for what could be measured, and that the drawing layers were not recorded", /The latest issued drawing set matches the model for what could be measured; the drawing layers were not recorded\./.test(text), text.slice(0, 400));
    check("a note says the layers were not measured and why", (await note.count()) === 1 && /Drawing layers were not measured: this issue froze objects on layers but not its layer table, so which of them its sheets showed is not known\./.test(flat(await note.innerText())) && (await note.getAttribute("data-consistency-state")) === "note", await note.count());
    check("no layer difference is made up against a table the issue did not keep", !/shown or hidden differently/.test(text));
    await drawingsSection(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "03-checks-layers-not-measured.png", "Checks, Evidence & exports, drawings section, for an issue without its layer table: matches only for what could be measured, and the note that the drawing layers were not measured");
  },
};

// ---- the run -----------------------------------------------------------------------------------------------------------------------------------
async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try {
    writeFileSync(file, text.replace(b.from, () => b.to));
    await new Promise((r) => setTimeout(r, 2500)); // the dev server reloads the module
    return await body();
  } finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}

/** Page text and details go into the evidence as ASCII. */
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));

const cases = scenarios.flatMap((name) => (red ? BREAKS[name].map((b) => ({ name, b })) : [{ name, b: null }]));
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { name, b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/${name}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: name, ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try {
          await SCENARIOS[name]({ page, vp, check, keepFile: (file, bytes, what) => keep(vp, file, bytes, what) });
        } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack);
          check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + JSON.stringify(f.detail).slice(0, 400) : ""}`);
        await context.close();
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ name, b }) => evidence.checks.some((c) => c.run.includes(`/${name} (${b.what})`) && !c.ok))) throw new Error("a break was not caught by its scenario"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
