// C-01 and C-02, polylines and splines, browser journey. Three scenarios, each in its own browser context from a freshly loaded demonstration design:
//   polyline  the Polyline tool: points picked on the plan and closed with the button; the inspector takes exact millimetres; points are added after and taken out with the least a polyline can have kept;
//             open and closed; a window and a crossing take it, a click on a corner of it is snapped to by a line drawn next to it; the Transform panel moves and copies it; a layer hides it; Undo and Delete
//   spline    the Spline tool: control points picked and finished with Enter; the inspector takes exact millimetres and a tolerance; the curve drawn is within that tolerance of the true B-spline (checked here
//             with an independent evaluation of the curve against the marks on the page); the least is kept; the spline's two ends snap and its inner control points do not
//   exchange  the DXF holds the polyline as one LWPOLYLINE with its vertices exact and the spline as one SPLINE with its control points, knots and tolerance, the unchanged file restores both, a changed file
//             brings X-Ray's own marked polyline back as one polyline and X-Ray's own cubic spline as one spline (DERIVED COPY 2026-11-07: the 2026-10-30 file expected separate lines and pieces; that changed on purpose
//             in C-01 and C-02 on 2026-10-31), and the IFC export says it does not carry them
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events; typing is real keyboard input.
//
//   node curves.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node curves.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against a deliberate break of the one rule it proves (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { alerts, checker, chooseTool, clickPlan, dragPlan, downloadOf, dxfEntities, importDxf, marksOf, openPanel, plan, press, selectionText, statuses, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["polyline", "spline", "exchange", "persistence"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "curves.red.json" : "curves.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "draftingCurves.ts", A + "dxfCurves.ts", A + "DraftingInspector.tsx", A + "drawing.ts", A + "selection.ts", A + "transforms.ts", A + "model.ts", A + "exchange.ts", A + "ArchitectWorkspace.tsx", "src/studio/projectBackupStorage.ts"];

/** The one rule each scenario proves, broken on purpose for the red run: the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  polyline: { file: A + "draftingCurves.ts", from: "if (poly.closed && poly.points.length > 2) out.push([poly.points.at(-1)!, poly.points[0]!]);", to: "", what: "a closed polyline is drawn and measured without its closing segment" },
  spline: { file: A + "draftingCurves.ts", from: "toSegment(q, a, b) <= tolerance);", to: "toSegment(q, a, b) <= tolerance * 40);", what: "the curve is cut into pieces forty times coarser than the tolerance says" },
  exchange: { file: A + "dxfCurves.ts", from: "put(0, \"LWPOLYLINE\", 100, \"AcDbEntity\", 8, layerFor(e.id, l), 100, \"AcDbPolyline\", 90, e.points.length, 70, e.closed ? 1 : 0, 38, shift.dz + l.elevation);", to: "put(0, \"LWPOLYLINE\", 100, \"AcDbEntity\", 8, layerFor(e.id, l), 100, \"AcDbPolyline\", 90, e.points.length, 70, 0, 38, shift.dz + l.elevation);", what: "a closed polyline is written to the DXF as an open one" },
  // DERIVED SCENARIO (2026-11-07): RED_BREAK=backup breaks the backup (it leaves the saved design out); anything else breaks the inch factor of a changed drawing (25.4 becomes 25).
  persistence: process.env.RED_BREAK === "backup"
    ? { file: "src/studio/projectBackupStorage.ts", from: "architecture: localStorage.getItem(architectKey(jobId)),", to: "architecture: null,", what: "a project backup leaves the saved design out" }
    : { file: A + "exchange.ts", from: "factor = ({ 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 } as Record<number, number>)[units];", to: "factor = ({ 1: 25, 2: 304.8, 4: 1, 5: 10, 6: 1000 } as Record<number, number>)[units];", what: "a drawing in inches is read with a factor of 25 instead of 25.4" },
};

const evidence = makeEvidence({ schema: "xray.c01-c02-polyline-spline.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
};

// ---- the arithmetic, done here (an independent B-spline) ---------------------------------------------------------------------------------------
const clamped = (n, p = 3) => [...Array(p + 1).fill(0), ...Array.from({ length: n - p - 1 }, (_, i) => i + 1), ...Array(p + 1).fill(n - p)];
/** Cox-de Boor, written here from the definition (not de Boor's triangular scheme the app uses). */
function basis(i, p, u, U, last) {
  if (p === 0) return (U[i] <= u && u < U[i + 1]) || (last && u === U[i + 1] && U[i] < U[i + 1] && U[i + 1] === U.at(-1)) ? 1 : 0;
  const a = U[i + p] - U[i], b = U[i + p + 1] - U[i + 1];
  return (a === 0 ? 0 : ((u - U[i]) / a) * basis(i, p - 1, u, U, last)) + (b === 0 ? 0 : ((U[i + p + 1] - u) / b) * basis(i + 1, p - 1, u, U, last));
}
const curveAt = (cps, u, U) => cps.reduce(([x, y], c, i) => { const w = basis(i, 3, u, U, true); return [x + w * c[0], y + w * c[1]]; }, [0, 0]);
function curveSamples(cps, n = 300000) {
  const U = clamped(cps.length), end = U[cps.length], samples = Array.from({ length: n + 1 }, (_, k) => curveAt(cps, (end * k) / n, U)), grid = new Map(), cell = 4;
  for (const s of samples) { const key = `${Math.floor(s[0] / cell)},${Math.floor(s[1] / cell)}`; (grid.get(key) ?? grid.set(key, []).get(key)).push(s); }
  samples.grid = grid; samples.cell = cell;
  return samples;
}
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The distance from a point to the nearest of the finely sampled curve, searched in the cells round it (the cells grow until something is found). */
function nearestOnCurve(samples, p) {
  const cx = Math.floor(p[0] / samples.cell), cy = Math.floor(p[1] / samples.cell);
  for (let r = 1; r < 400; r += 2) {
    let best = Infinity;
    for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (const s of samples.grid.get(`${x},${y}`) ?? []) best = Math.min(best, distance(s, p));
    if (best < (r - 1) * samples.cell || best < Infinity && r > 3) return best;
  }
  return Infinity;
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const sameXY = (a, b) => a[0] === b[0] && a[1] === b[1];

const POLY = [[500.5, -1100.25], [3500, -1100.25], [3500, -400.5], [500.5, -400.5]];
// The spline is drawn with clicks in the free band above the building and then typed into place, east of the building, clear of every other mark.
const CLICKED = [[500, -700], [1500, -1300], [2800, -300], [4200, -1250], [5600, -350], [7000, -1100]];
const CPS = [[12000, 2500], [13000, 1700], [14300, 2900], [15700, 1800], [17100, 2800], [18500, 2000]];
const lineSegmentsOf = (project, id) => (project.lines ?? []).filter((l) => l.id !== id);

/** The straight pieces the plan draws for one object: the ends of each mark, in drawing order. */
const marksOfObject = (page, id) => plan(page).locator(`line[data-entity-id="${id}"]`).evaluateAll((els) => els.map((e) => [[Number(e.getAttribute("x1")), Number(e.getAttribute("y1"))], [Number(e.getAttribute("x2")), Number(e.getAttribute("y2"))]]));

/** Everything one scenario needs from the page. */
function tools(page) {
  const t = {
    async start() { await openDesignWorkspace(page); },
    inspector: () => page.getByTestId("drafting-inspector"),
    /** Type exact numbers into one point of the inspector: the point is taken when the field is left. */
    async setPoint(label, x, y) {
      for (const [axis, value] of [["X", x], ["Y", y]]) { const f = t.inspector().getByLabel(`${label} ${axis} mm`, { exact: true }); await typeInto(page, f, String(value)); await page.keyboard.press("Tab"); await page.waitForTimeout(450); }
    },
    async draw(tool, points, finishWith) {
      await chooseTool(page, tool);
      for (const pt of points) await clickPlan(page, pt);
      if (finishWith === "Enter") { await page.keyboard.press("Enter"); await page.waitForTimeout(600); } else await press(page, page.getByRole("button", { name: finishWith }));
    },
    async undo() { const b = page.getByRole("button", { name: /^Undo:/ }); const label = (await b.innerText()).replace(/\s+/g, " ").trim(); await press(page, b); return label; },
    only: async () => { const p = await storedProject(page); return { poly: (p.polylines ?? [])[0], spline: (p.splines ?? [])[0], p }; },
    text: async () => (await t.inspector().innerText()).replace(/\s+/g, " ").trim(),
  };
  return t;
}

// ---- the scenarios ----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async polyline({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.draw("Polyline", [[500, -1100], [3500, -1100], [3500, -400], [500, -400]], /^Close polyline/);
    let { poly, p } = await t.only();
    check("four clicks and Close polyline make one polyline of four points, closed, selected", p.polylines.length === 1 && poly.points.length === 4 && poly.closed === true && (await selectionText(page)) === "Selected: 1 polyline", { points: poly?.points.length, selection: await selectionText(page) });
    check("its points are where the clicks were, to the pixel the plan is drawn at (within 20 mm)", [[500, -1100], [3500, -1100], [3500, -400], [500, -400]].every((c, i) => distance(c, poly.points[i]) < 20), poly.points);
    check("the inspector names it and its length", /^4 points . [\d,.]+ mm long . closed/.test(await t.text()) && (await page.getByRole("heading", { level: 2, name: "Polyline", exact: true }).count()) === 1, { text: (await t.text()).slice(0, 80), headings: await page.getByRole("heading", { level: 2, name: "Polyline", exact: true }).count() });
    for (const [i, [x, y]] of POLY.entries()) await t.setPoint(`Point ${i + 1}`, x, y);
    ({ poly, p } = await t.only());
    check("typed into the inspector, every point is stored to the digit: 500.5, -1100.25 / 3500, -1100.25 / 3500, -400.5 / 500.5, -400.5", JSON.stringify(poly.points) === JSON.stringify(POLY), poly.points);
    check("the length reads 7,398.5 mm, the perimeter of that rectangle", /7,398\.5 mm long . closed/.test(await t.text()), (await t.text()).slice(0, 90));
    await page.evaluate(() => window.scrollTo(0, 0)); await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "01-polyline-drawn.png", "the polyline on the plan, selected, above the building");
    // Add after, remove, the least.
    await press(page, page.getByRole("button", { name: "Add a point after Point 2", exact: true }));
    ({ poly } = await t.only());
    check("Add after Point 2 puts a fifth point halfway along that edge, and the length does not change", poly.points.length === 5 && sameXY(poly.points[2], [3500, -750.375]) && /7,398\.5 mm long/.test(await t.text()), poly.points[2]);
    await press(page, page.getByRole("button", { name: "Remove Point 3", exact: true }));
    ({ poly } = await t.only());
    check("Remove Point 3 takes it out again: the four points are as they were", JSON.stringify(poly.points) === JSON.stringify(POLY), poly.points.length);
    await press(page, page.getByRole("button", { name: "Remove Point 4", exact: true }));
    await press(page, page.getByRole("button", { name: "Remove Point 3", exact: true }));
    check("a closed polyline cannot go below three points: the sentence says so and the polyline keeps its three", /A closed polyline needs at least 3 points\. Delete the polyline instead\./.test(await alerts(page)) && (await t.only()).poly.points.length === 3, await alerts(page));
    await t.undo();
    check("an Undo takes the refusal away: it was made against a design that is not the one shown now", !/A closed polyline needs at least 3 points/.test(await alerts(page)) && (await t.only()).poly.points.length === 4, await alerts(page));
    await press(page, page.getByRole("button", { name: /^Redo:/ }));
    check("and a Redo brings the triangle back, with no refusal", (await t.only()).poly.points.length === 3 && !/A closed polyline needs at least 3 points/.test(await alerts(page)), (await t.only()).poly.points.length);
    await chooseTool(page, "Select"); await dragPlan(page, [-300, -1500], [4000, -300]); // Undo and Redo clear the selection: pick the polyline again
    await press(page, page.getByRole("button", { name: "Add a point after Point 2", exact: true }));
    await t.setPoint("Point 3", POLY[2][0], POLY[2][1]); await t.setPoint("Point 4", POLY[3][0], POLY[3][1]);
    ({ poly } = await t.only());
    check("a point added and the last two typed make the rectangle again, closed", poly.points.length === 4 && poly.closed && JSON.stringify(poly.points) === JSON.stringify(POLY), poly.points);
    await t.inspector().getByRole("checkbox").uncheck(); await page.waitForTimeout(600);
    ({ poly } = await t.only());
    check("Closed unticked makes it open: the closing edge goes and the length is 6,698.8 mm (2999.5 + 699.75 + 2999.5, rounded)", poly.closed === false && /6,698.8 mm long . open/.test(await t.text()), await t.text());
    await t.inspector().getByRole("checkbox").check(); await page.waitForTimeout(600);
    check("ticked again it is closed and 7,398.5 mm", (await t.only()).poly.closed === true && /7,398\.5 mm long . closed/.test(await t.text()));
    // Selection.
    await chooseTool(page, "Select"); await page.keyboard.press("Escape");
    await dragPlan(page, [-300, -1500], [4000, 100]);
    check("a window drag round it takes it whole", (await selectionText(page)) === "Selected: 1 polyline", await selectionText(page));
    await dragPlan(page, [4000, -900], [3000, -700]);
    check("a crossing drag, right to left, that only touches its east edge takes it too", (await selectionText(page)) === "Selected: 1 polyline", await selectionText(page));
    // Snaps: a line drawn next to a corner starts exactly on it, and so does one next to the middle of an edge.
    await chooseTool(page, "Line"); await clickPlan(page, [3510, -400]); await clickPlan(page, [6000, 500]);
    let lines = (await storedProject(page)).lines;
    check("a line started a few pixels from the corner (3500, -400.5) of the polyline starts exactly on it: the polyline's corners snap", lines.length === 1 && sameXY(lines[0].a, [3500, -400.5]), lines[0]?.a);
    await chooseTool(page, "Line"); await clickPlan(page, [2020, -1095]); await clickPlan(page, [2000, 700]);
    lines = (await storedProject(page)).lines;
    check("and one started near the middle of the top edge starts exactly on its middle, (2000.25, -1100.25)", lines.length === 2 && sameXY(lines[1].a, [2000.25, -1100.25]), lines[1]?.a);
    // The Transform panel moves and copies it, exactly.
    await chooseTool(page, "Select"); await dragPlan(page, [-300, -1500], [4000, -300]);
    const panel = page.locator("details").filter({ has: page.locator("summary", { hasText: "Move, rotate, scale or copy" }) }).first();
    const openTransform = async () => { await panel.locator("summary").scrollIntoViewIfNeeded(); if (!(await panel.evaluate((el) => el.open))) { await panel.locator("summary").click(); await page.waitForTimeout(400); } };
    await openTransform();
    await typeInto(page, panel.getByLabel(/^Move by/), "1000,-500");
    await press(page, panel.getByRole("button", { name: /^Move/ }));
    await press(page, panel.getByRole("button", { name: "Move", exact: true }));
    ({ poly } = await t.only());
    check("Move by 1000,-500 moves every point by exactly that", JSON.stringify(poly.points) === JSON.stringify(POLY.map(([x, y]) => [x + 1000, y - 500])), poly.points);
    const label = await t.undo();
    check("one Undo puts it back", JSON.stringify((await t.only()).poly.points) === JSON.stringify(POLY) && /Undo: /.test(label), label);
    // Layers.
    const layers = await openPanel(page, "layer-panel");
    await typeInto(page, layers.getByLabel("New layer name"), "Drafting"); await press(page, layers.getByRole("button", { name: "Add layer", exact: true }));
    await chooseTool(page, "Select"); await dragPlan(page, [-300, -1500], [4000, -300]);
    await press(page, layers.getByRole("button", { name: "Move selection", exact: true }));
    await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true }));
    p = await storedProject(page);
    const drafting = p.drawingLayers.find((l) => l.name === "Drafting");
    check("the polyline is on the layer Drafting, like any object", p.polylines[0].layerId === drafting.id);
    await press(page, layers.getByRole("button", { name: "Hide layer Drafting", exact: true }));
    check("hiding it takes its four segments off the plan and it is no longer selected", (await marksOf(page, p.polylines[0].id)) === 0 && (await selectionText(page)) === "", await marksOf(page, p.polylines[0].id));
    await press(page, layers.getByRole("button", { name: "Hide layer Drafting", exact: true }));
    check("showing it puts the four segments back", (await marksOf(page, p.polylines[0].id)) === 4, await marksOf(page, p.polylines[0].id));
    // Copy and delete.
    await chooseTool(page, "Select"); await dragPlan(page, [-300, -1500], [4000, -300]);
    await openTransform();
    await typeInto(page, panel.getByLabel(/^Step between copies/), "6000,0");
    await press(page, panel.getByRole("button", { name: /^Copy/ }));
    await press(page, panel.getByRole("button", { name: "Copy", exact: true }));
    p = await storedProject(page);
    check("Copy by 6000,0 makes a second polyline with its own id, on the same layer, 6000 mm to the east", p.polylines.length === 2 && p.polylines[1].id !== p.polylines[0].id && p.polylines[1].layerId === drafting.id && JSON.stringify(p.polylines[1].points) === JSON.stringify(POLY.map(([x, y]) => [x + 6000, y])), p.polylines.map((x) => x.points[0]));
    await chooseTool(page, "Select"); await clickPlan(page, [6000 + 500.5, -1000]); // on the copy's west edge (x = 6500.5)
    await page.keyboard.press("Delete"); await page.waitForTimeout(600);
    p = await storedProject(page);
    check("Delete takes the selected polyline and only it", p.polylines.length === 1 && sameXY(p.polylines[0].points[0], POLY[0]), p.polylines.length);
    const undone = await t.undo();
    check("Undo brings it back and says what it was", (await storedProject(page)).polylines.length === 2 && /Undo: /.test(undone), undone);
    await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-polylines-after-copy.png", "the polyline and its copy 6000 mm east on the plan");
  },

  async spline({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.draw("Spline", CLICKED, "Enter");
    let { spline, p } = await t.only();
    check("six clicks and Enter make one spline of six control points, selected", p.splines.length === 1 && spline.controlPoints.length === 6 && (await selectionText(page)) === "Selected: 1 spline", { n: spline?.controlPoints.length, selection: await selectionText(page) });
    check("the inspector says cubic, within 1 mm", /^6 control points . [\d,.]+ mm long . cubic, within 1 mm/.test(await t.text()) && (await page.getByRole("heading", { level: 2, name: "Spline", exact: true }).count()) === 1, { text: (await t.text()).slice(0, 90), headings: await page.getByRole("heading", { level: 2, name: "Spline", exact: true }).count() });
    for (const [i, [x, y]] of CPS.entries()) await t.setPoint(`Control point ${i + 1}`, x, y);
    ({ spline, p } = await t.only());
    check("typed into the inspector, every control point is stored to the digit", JSON.stringify(spline.controlPoints) === JSON.stringify(CPS), spline.controlPoints);
    await press(page, page.getByRole("button", { name: "Fit", exact: true })); // the spline is east of the building: bring both into view
    await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    // The curve on the page is within the tolerance of the true B-spline.
    const samples = curveSamples(CPS);
    const within = async (tolerance) => {
      const marks = await marksOfObject(page, spline.id);
      let worstVertex = 0, worstChord = 0;
      for (const [a, b] of marks) { worstVertex = Math.max(worstVertex, nearestOnCurve(samples, a), nearestOnCurve(samples, b)); worstChord = Math.max(worstChord, nearestOnCurve(samples, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])); }
      return { pieces: marks.length, worstVertex, worstChord, first: marks[0]?.[0], last: marks.at(-1)?.[1], ok: marks.length > 3 && worstVertex < 0.03 && worstChord <= tolerance + 0.03 };
    };
    const coarse = await within(1);
    check("at the default 1 mm the plan draws the curve as straight pieces whose ends are on the true curve and whose middles are within 1 mm of it", coarse.ok, coarse);
    check("the curve starts at the first control point and ends at the last", sameXY(coarse.first, CPS[0]) && sameXY(coarse.last, CPS.at(-1)), [coarse.first, coarse.last]);
    await shot(page, vp.name, "03-spline-drawn.png", "the spline on the plan, selected: a smooth curve through the control point area");
    await typeInto(page, t.inspector().getByLabel(/^Tolerance mm/), "0.05"); await press(page, t.inspector().getByRole("button", { name: "Set tolerance", exact: true }));
    const fine = await within(0.05);
    check("at 0.05 mm the same curve is drawn in more pieces, still on the curve, and the middles are within 0.05 mm", fine.pieces > coarse.pieces * 2 && fine.ok, { coarse: coarse.pieces, fine: fine.pieces, worst: fine.worstChord });
    check("the tolerance is saved as typed", (await t.only()).spline.tolerance === 0.05);
    await typeInto(page, t.inspector().getByLabel(/^Tolerance mm/), "0.001"); await press(page, t.inspector().getByRole("button", { name: "Set tolerance", exact: true }));
    check("a tolerance below 0.01 mm is refused with the limits", /The spline tolerance must be between 0\.01 and 100 mm\./.test(await alerts(page)) && (await t.only()).spline.tolerance === 0.05, await alerts(page));
    // Control points: added after, taken out, the least.
    await press(page, page.getByRole("button", { name: "Add a control point after Control point 3", exact: true }));
    check("Add after Control point 3 puts a seventh halfway between 3 and 4", (await t.only()).spline.controlPoints.length === 7 && sameXY((await t.only()).spline.controlPoints[3], [15000, 2350]), (await t.only()).spline.controlPoints[3]);
    await press(page, page.getByRole("button", { name: "Remove Control point 4", exact: true }));
    check("Remove takes it out again: the six are as they were", JSON.stringify((await t.only()).spline.controlPoints) === JSON.stringify(CPS));
    for (let i = 0; i < 2; i++) await press(page, page.getByRole("button", { name: "Remove Control point 6", exact: true }).or(page.getByRole("button", { name: "Remove Control point 5", exact: true })).first());
    check("down to four control points", (await t.only()).spline.controlPoints.length === 4, (await t.only()).spline.controlPoints.length);
    await press(page, page.getByRole("button", { name: "Remove Control point 4", exact: true }));
    check("a spline cannot go below four control points: the sentence says so and the spline keeps its four", /A spline needs at least 4 control points\. Delete the spline instead\./.test(await alerts(page)) && (await t.only()).spline.controlPoints.length === 4, await alerts(page));
    // Snaps: the ends snap, the inner control points do not (they are not on the curve).
    await t.undo(); await t.undo();
    await chooseTool(page, "Line"); await clickPlan(page, [CPS[0][0] + 12, CPS[0][1] + 8]); await clickPlan(page, [CPS[0][0], 1000]);
    let lines = (await storedProject(page)).lines;
    check("a line started a few pixels from the spline's first control point starts exactly on it", lines.length === 1 && sameXY(lines[0].a, CPS[0]), lines[0]?.a);
    await chooseTool(page, "Line"); await clickPlan(page, [CPS[2][0] + 12, CPS[2][1] + 8]); await clickPlan(page, [CPS[2][0] + 12, 1000]);
    lines = (await storedProject(page)).lines;
    check("one started near an inner control point is not snapped to it: it is not on the curve", lines.length === 2 && !sameXY(lines[1].a, CPS[2]) && distance(lines[1].a, CPS[2]) < 40, lines[1]?.a);
  },

  async exchange({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    await t.draw("Polyline", [[500, -1100], [3500, -1100], [3500, -400], [500, -400]], /^Close polyline/);
    for (const [i, [x, y]] of POLY.entries()) await t.setPoint(`Point ${i + 1}`, x, y);
    await t.draw("Spline", CLICKED, "Enter");
    for (const [i, [x, y]] of CPS.entries()) await t.setPoint(`Control point ${i + 1}`, x, y);
    await typeInto(page, t.inspector().getByLabel(/^Tolerance mm/), "0.25"); await press(page, t.inspector().getByRole("button", { name: "Set tolerance", exact: true }));
    const design = await storedProject(page);
    check("the design holds one polyline of four exact points and one spline of six exact control points with tolerance 0.25", design.polylines.length === 1 && design.splines.length === 1 && JSON.stringify(design.polylines[0].points) === JSON.stringify(POLY) && JSON.stringify(design.splines[0].controlPoints) === JSON.stringify(CPS) && design.splines[0].tolerance === 0.25);
    const file = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-curves.dxf", readFileSync(file.path), "the DXF of the demonstration design with one closed polyline and one spline");
    const entities = dxfEntities(file.text), kinds = entities.map((e) => e.type);
    const closed = entities.find((e) => e.type === "LWPOLYLINE" && e.groups.get("90")?.[0] === "4" && e.groups.get("10")?.[0] === "500.5"), spline = entities.find((e) => e.type === "SPLINE");
    check("the polyline is one LWPOLYLINE of four vertices, closed, and the spline one SPLINE: no LINE was written for either", Boolean(closed) && Boolean(spline) && kinds.filter((k) => k === "SPLINE").length === 1, kinds.reduce((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {}));
    check("the polyline's vertices are exact, x then y (north up): x 500.5, 3500, 3500, 500.5 and y 1100.25, 1100.25, 400.5, 400.5 (the design's y of -1100.25 is 1100.25 north)", closed && closed.groups.get("70")[0] === "1" && JSON.stringify(closed.groups.get("10")) === JSON.stringify(["500.5", "3500", "3500", "500.5"]) && JSON.stringify(closed.groups.get("20")) === JSON.stringify(["1100.25", "1100.25", "400.5", "400.5"]), closed?.groups.get("10"));
    check("the spline is degree 3 with 10 knots and 6 control points and its tolerance 0.25 as the fit tolerance", spline && spline.groups.get("71")[0] === "3" && spline.groups.get("72")[0] === "10" && spline.groups.get("73")[0] === "6" && spline.groups.get("44")[0] === "0.25", spline && ["71", "72", "73", "44"].map((c) => spline.groups.get(c)));
    check("its knots are the clamped uniform vector 0 0 0 0 1 2 3 3 3 3 and its control points are exact", spline && JSON.stringify(spline.groups.get("40")) === JSON.stringify(clamped(6).map(String)) && JSON.stringify(spline.groups.get("10")) === JSON.stringify(CPS.map(([x]) => String(x))) && JSON.stringify(spline.groups.get("20")) === JSON.stringify(CPS.map(([, y]) => String(-y))), spline?.groups.get("40"));
    // The unchanged file restores both.
    await importDxf(page, file.path);
    const restored = await storedProject(page);
    check("the unchanged file restores the polyline and the spline as they were, bit for bit", JSON.stringify(restored.polylines) === JSON.stringify(design.polylines) && JSON.stringify(restored.splines) === JSON.stringify(design.splines), restored.splines?.[0]?.tolerance);
    // A changed file reads them as geometry.
    const edited = file.text.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
    await importDxf(page, { name: "architect-design-curves-edited.dxf", mimeType: "application/dxf", buffer: Buffer.from(edited) });
    const q = await storedProject(page), key = (a, b) => `${a[0] + 0},${a[1] + 0}>${b[0] + 0},${b[1] + 0}`, have = new Set(q.lines.map((l) => key(l.a, l.b)));
    check("a changed drawing brings X-Ray's own polyline and spline back as ONE polyline object and ONE spline object, and the rest (the design's outlines, the added line) as lines", (q.polylines ?? []).length === 1 && (q.splines ?? []).length === 1 && q.lines.length > 20, { polylines: (q.polylines ?? []).length, splines: (q.splines ?? []).length, lines: q.lines.length });
    check("the polyline came back as ONE closed polyline of its four exact points, and its four edges are not among the lines", JSON.stringify(q.polylines?.[0]?.points) === JSON.stringify(POLY) && q.polylines?.[0]?.closed === true && POLY.every((a, i) => { const b = POLY[(i + 1) % 4]; return !have.has(key(a, b)) && !have.has(key(b, a)); }), q.polylines?.[0]);
    const known = new Set([...POLY.map((a, i) => key(a, POLY[(i + 1) % 4])), ...POLY.map((a, i) => key(POLY[(i + 1) % 4], a)), key(design.section.a, design.section.b), key([100, -100], [200, -100])]);
    const pieces = q.lines.filter((l) => !known.has(key(l.a, l.b)) && l.a[0] >= 11000 && l.b[0] >= 11000);
    const samples = curveSamples(CPS);
    const worst = pieces.reduce((m, l) => Math.max(m, nearestOnCurve(samples, [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]), nearestOnCurve(samples, l.a), nearestOnCurve(samples, l.b)), 0);
    check("the spline came back as ONE spline of its six exact control points with tolerance 0.25, and no straight pieces of it are among the lines", JSON.stringify(q.splines?.[0]?.controlPoints) === JSON.stringify(CPS) && q.splines?.[0]?.tolerance === 0.25 && pieces.length === 0, { spline: q.splines?.[0], pieces: pieces.length, worst });
    const said = await page.locator(".arch-saved").innerText();
    check("and the import says so: the polylines X-Ray marked and the splines in X-Ray's own form were read as objects, and it does not say 'straight segments' (that sentence is only for other splines)", /Polylines X-Ray marked as its own were read as polylines/.test(said) && /Splines in X-Ray's own form \(a cubic with clamped uniform knots\) were read as splines with their control points/.test(said) && !/Splines were read as straight segments/.test(said), said.slice(0, 320));
    // IFC: named as not carried.
    await press(page, page.getByRole("button", { name: "Load demonstration", exact: true }));
    await page.getByRole("button", { name: "Confirm design change" }).click().catch(() => {}); await page.waitForTimeout(1500);
    await t.draw("Polyline", [[500, -1100], [3500, -1100], [3500, -400]], "Enter");
    await t.draw("Spline", CLICKED, "Enter");
    await press(page, page.getByRole("button", { name: "Export IFC", exact: true }));
    const notice = (await page.getByText(/IFC export does not carry/).first().innerText().catch(() => "")).replace(/\s+/g, " ");
    check("the IFC export says it does not carry them: 2 drafted lines, circles, arcs, polylines and splines", /IFC export does not carry:.*2 drafted lines, circles, arcs, polylines and splines/.test(notice), notice.slice(0, 200));
    await page.getByText(/IFC export does not carry/).first().scrollIntoViewIfNeeded(); await shot(page, vp.name, "04-ifc-notice.png", "the notice after an IFC export: what the file does not carry, counting the polyline and the spline");
  },

  /**
   * DERIVED SCENARIO (2026-11-07, proof only, no source touched): the routes the sentences of C-01 and C-02 name that the 2026-10-30 journey did not run.
   *   units    a changed drawing written in millimetres, centimetres, metres, inches and feet (a line, a circle, an arc, a marked polyline, a spline of X-Ray's own form), imported through Import DXF: every number is the file's
   *            number times the unit's factor, to 1e-9 mm, the y turned; the spline's fit tolerance comes in millimetres
   *   reload   a polyline, a spline, a line and a circle drawn with the app's own tools (the numbers typed or the pixels clicked), an arc added to the saved record, then the page reloaded: the app draws every one of them, and when it
   *            saves again (one more line drawn) every one of them is in the saved record exactly as it was
   *   backup   the same design saved as a project backup, the five kinds taken out of the saved record, the page reloaded, and the backup inspected and restored through Review restore impact: the saved record holds the five kinds again, exactly
   * Each part is run on its own: a part that fails does not stop the next.
   */
  async persistence({ page, vp, check }) {
    const t = tools(page);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const part = async (name, body) => { try { await body(); } catch (e) { check(`${name}: ran to its end (${clean(e.message).split("\n")[0].slice(0, 170)})`, false); } };
    const loadDemonstration = async () => { await press(page, page.getByRole("button", { name: "Load demonstration", exact: true })); await page.getByRole("button", { name: "Confirm design change" }).click().catch(() => {}); await page.waitForTimeout(1800); };
    const reopenDesign = async () => {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(900);
      await plan(page).waitFor();
    };
    const KINDS = ["lines", "circles", "arcs", "polylines", "splines"];
    const kindsOf = (p) => Object.fromEntries(KINDS.map((k) => [k, p?.[k] ?? []]));
    await t.start();

    // ---- units ----------------------------------------------------------------------------------------------------------------------------------
    await part("units", async () => {
      const UNITS = [["millimetres", 4, 1], ["centimetres", 5, 10], ["metres", 6, 1000], ["inches", 1, 25.4], ["feet", 2, 304.8]];
      // What the design should hold, in design millimetres (y south): awkward numbers on purpose.
      const WANT = {
        line: { a: [12345.678901, -2345.6789], b: [15432.109876, -3456.789012] },
        circle: { center: [20000.123456, 1000.654321], radius: 321.987654 },
        arc: { center: [23000.111111, 4000.222222], radius: 1234.567891, fileStart: 18, fileEnd: 126 },
        polyline: [[1500.5, -1100.25], [3500.125, -1100.25], [3500.125, -400.5], [1500.5, -400.5]],
        spline: { points: [[5000.123456, -6500.654321], [5800.25, -7200.5], [6800.75, -6600.125], [7600.987654, -7300.333333]], tolerance: 0.25 },
      };
      const dxfIn = (insunits, factor) => {
        const v = (mm) => String(mm / factor), file = ([x, y]) => [v(x), v(-y)]; // the file's y runs north
        const entities = [
          ["0", "LINE", "8", "0", "100", "AcDbLine", "10", file(WANT.line.a)[0], "20", file(WANT.line.a)[1], "30", "0", "11", file(WANT.line.b)[0], "21", file(WANT.line.b)[1], "31", "0"],
          ["0", "CIRCLE", "8", "0", "100", "AcDbCircle", "10", file(WANT.circle.center)[0], "20", file(WANT.circle.center)[1], "30", "0", "40", v(WANT.circle.radius)],
          ["0", "ARC", "8", "0", "100", "AcDbCircle", "10", file(WANT.arc.center)[0], "20", file(WANT.arc.center)[1], "30", "0", "40", v(WANT.arc.radius), "100", "AcDbArc", "50", String(WANT.arc.fileStart), "51", String(WANT.arc.fileEnd)],
          ["0", "LWPOLYLINE", "100", "AcDbEntity", "8", "0", "100", "AcDbPolyline", "90", String(WANT.polyline.length), "70", "1", ...WANT.polyline.flatMap((pt) => ["10", file(pt)[0], "20", file(pt)[1]]), "1001", "XRAY", "1000", "polyline"],
          ["0", "SPLINE", "8", "0", "100", "AcDbSpline", "210", "0", "220", "0", "230", "1", "70", "8", "71", "3", "72", "8", "73", String(WANT.spline.points.length), "74", "0", "42", "0.0000001", "43", "0.0000001", "44", v(WANT.spline.tolerance),
            ...[0, 0, 0, 0, 1, 1, 1, 1].flatMap((k) => ["40", String(k)]), ...WANT.spline.points.flatMap((pt) => ["10", file(pt)[0], "20", file(pt)[1], "30", "0"])],
        ];
        return ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", String(insunits), "0", "ENDSEC", "0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LAYER", "70", "1", "0", "LAYER", "2", "0", "70", "0", "62", "7", "6", "CONTINUOUS", "0", "ENDTAB", "0", "ENDSEC",
          "0", "SECTION", "2", "ENTITIES", ...entities.flat(), "0", "ENDSEC", "0", "EOF", ""].join("\n");
      };
      for (const [name, insunits, factor] of UNITS) {
        await importDxf(page, { name: `curves-in-${name}.dxf`, mimeType: "application/dxf", buffer: Buffer.from(dxfIn(insunits, factor)) });
        const q = await storedProject(page), worst = { value: 0, where: "" };
        const near = (label, a, b) => { const d = Math.abs(a - b); if (!(d <= worst.value)) { worst.value = d; worst.where = label; } };
        const line = q.lines?.[0], circle = q.circles?.[0], arc = q.arcs?.[0], poly = q.polylines?.[0], spline = q.splines?.[0];
        const counts = { lines: q.lines?.length, circles: q.circles?.length, arcs: q.arcs?.length, polylines: q.polylines?.length, splines: q.splines?.length };
        if (line) { WANT.line.a.forEach((n, i) => near("line a", line.a[i], n)); WANT.line.b.forEach((n, i) => near("line b", line.b[i], n)); }
        if (circle) { WANT.circle.center.forEach((n, i) => near("circle centre", circle.center[i], n)); near("circle radius", circle.radius, WANT.circle.radius); }
        if (arc) { WANT.arc.center.forEach((n, i) => near("arc centre", arc.center[i], n)); near("arc radius", arc.radius, WANT.arc.radius); near("arc start", arc.startAngle, (-WANT.arc.fileEnd * Math.PI) / 180); near("arc end", arc.endAngle, (-WANT.arc.fileStart * Math.PI) / 180); }
        if (poly) { poly.points.forEach((pt, i) => { near("polyline x", pt[0], WANT.polyline[i][0]); near("polyline y", pt[1], WANT.polyline[i][1]); }); }
        if (spline) { spline.controlPoints.forEach((pt, i) => { near("spline x", pt[0], WANT.spline.points[i][0]); near("spline y", pt[1], WANT.spline.points[i][1]); }); near("spline tolerance", spline.tolerance, WANT.spline.tolerance); }
        check(`units, ${name} (factor ${factor}): a changed drawing in ${name} comes in as one line, one circle, one arc, one polyline (X-Ray's own, marked) and one spline (X-Ray's own form)`, same(counts, { lines: 1, circles: 1, arcs: 1, polylines: 1, splines: 1 }) && poly?.closed === true && spline?.controlPoints.length === 4, counts);
        check(`units, ${name}: every number is the file's number times ${factor} to within 1e-9 mm (the y turned; the arc's angles turned and swapped; the spline's fit tolerance in millimetres)`, worst.value <= 1e-9, { worst: worst.value, where: worst.where });
      }
    });

    // ---- reload -----------------------------------------------------------------------------------------------------------------------------------
    let saved = null;
    await part("reload", async () => {
      await loadDemonstration();
      await t.draw("Polyline", [[500, -1100], [3500, -1100], [3500, -400], [500, -400]], /^Close polyline/);
      for (const [i, [x, y]] of POLY.entries()) await t.setPoint(`Point ${i + 1}`, x, y);
      await t.draw("Spline", CLICKED, "Enter");
      for (const [i, [x, y]] of CPS.entries()) await t.setPoint(`Control point ${i + 1}`, x, y);
      await typeInto(page, t.inspector().getByLabel(/^Tolerance mm/), "0.25"); await press(page, t.inspector().getByRole("button", { name: "Set tolerance", exact: true }));
      await chooseTool(page, "Line"); await clickPlan(page, [4300, -1300]); await clickPlan(page, [6900, -1100]);
      await chooseTool(page, "Circle"); await clickPlan(page, [8000, -1200]); await clickPlan(page, [8460, -1200]);
      let p = await storedProject(page);
      check("reload: the app's own tools made one polyline of four exact typed points, one spline of six exact typed control points with tolerance 0.25, a line and a circle (their numbers are the pixels of the clicks)", p.polylines?.length === 1 && same(p.polylines[0].points, POLY) && p.splines?.length === 1 && same(p.splines[0].controlPoints, CPS) && p.splines[0].tolerance === 0.25 && p.lines?.length === 1 && p.circles?.length === 1, { lines: p.lines?.length, circles: p.circles?.length, polylines: p.polylines?.length, splines: p.splines?.length });
      // An arc the tools do not offer here is put into the saved record, so that the reload has to carry it too.
      await page.evaluate(() => {
        const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)), q = JSON.parse(localStorage.getItem(key));
        q.arcs = [...(q.arcs ?? []), { id: "arc-persistence-1", revision: 1, levelId: q.levels[0].id, center: [23000.111111, 4000.222222], radius: 1234.567891, startAngle: 0.3141592653589793, endAngle: 2.2, clockwise: false }];
        localStorage.setItem(key, JSON.stringify(q));
      });
      const before = kindsOf(await storedProject(page));
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(1500);
      await reopenDesign();
      const ids = KINDS.flatMap((k) => before[k].map((e) => e.id));
      const drawn = await Promise.all(ids.map((id) => marksOf(page, id)));
      check("reload: after a page reload the app loads the saved design and draws every one of the five objects (a line, a circle, an arc, a polyline, a spline)", ids.length === 5 && drawn.every((n) => n > 0), { ids: ids.length, marks: drawn });
      check("reload: the saved record is exactly what it was before the reload (loading changed nothing)", same(kindsOf(await storedProject(page)), before));
      await shot(page, vp.name, "05-after-reload.png", "the design after a page reload: the polyline, the spline, the line, the circle and the arc are drawn");
      await chooseTool(page, "Line"); await clickPlan(page, [4300, -1400]); await clickPlan(page, [5200, -1400]);
      p = await storedProject(page);
      const after = kindsOf(p);
      check("reload: when the app saves again (one more line drawn) every one of the five objects is in the saved record exactly as it was, the numbers to the digit", KINDS.every((k) => before[k].every((e) => same(after[k].find((x) => x.id === e.id), e))) && after.lines.length === before.lines.length + 1, { lines: after.lines.length });
      saved = kindsOf(p);
    });

    // ---- backup -----------------------------------------------------------------------------------------------------------------------------------
    await part("backup", async () => {
      if (!saved) throw Error("there is no design from the reload part");
      const backupName = `curves-${vp.name}`;
      const openBackups = async () => {
        await page.getByRole("button", { name: "Project", exact: true }).click();
        await page.getByRole("button", { name: "Backups", exact: true }).click();
        await page.getByRole("heading", { name: /Project backups/ }).waitFor();
      };
      await openBackups();
      await page.getByLabel("Backup name").fill(backupName);
      await page.getByRole("button", { name: "Save project backup" }).click();
      await page.getByRole("status").filter({ hasText: "saved and verified on this device" }).waitFor({ timeout: 30000 });
      check("backup: the design (a line twice, a circle, an arc, a polyline and a spline) is saved as a project backup and the app says it was saved and verified", (await page.locator(".backup-item").filter({ hasText: backupName }).count()) === 1);
      // The five kinds are lost from the saved record (the way a clean profile would not have them), then the page is reloaded.
      await page.evaluate((kinds) => {
        const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)), q = JSON.parse(localStorage.getItem(key));
        for (const k of kinds) q[k] = [];
        localStorage.setItem(key, JSON.stringify(q));
      }, KINDS);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(1500);
      const gone = kindsOf(await storedProject(page));
      check("backup: with the five kinds taken out and the page reloaded the saved record holds none of them", KINDS.every((k) => gone[k].length === 0));
      await openBackups();
      const item = page.locator(".backup-item").filter({ hasText: backupName });
      await item.getByRole("button", { name: "Inspect", exact: true }).click();
      const reviewButton = page.getByRole("button", { name: "Review restore impact", exact: true });
      await reviewButton.scrollIntoViewIfNeeded(); await reviewButton.click();
      const restore = page.getByRole("button", { name: "Restore this snapshot and reload", exact: true });
      await restore.waitFor({ timeout: 60000 }); await restore.scrollIntoViewIfNeeded();
      await shot(page, vp.name, "06-restore-impact.png", "the restore impact review of the backup, before the restore");
      await restore.click();
      const openWorkspace = page.getByRole("button", { name: "Open workspace", exact: true });
      await openWorkspace.waitFor({ timeout: 90000 }); await openWorkspace.click();
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(2000);
      const restoredRecord = await storedProject(page), restored = kindsOf(restoredRecord);
      check("backup: after the restore there is a saved design record", restoredRecord !== null, restoredRecord === null ? "no saved design record" : "present");
      check("backup: after the restore the saved record holds the five kinds again, exactly as they were when the backup was made (a line twice, a circle, an arc, a polyline, a spline)", same(restored, saved), { lines: restored.lines.length, circles: restored.circles.length, arcs: restored.arcs.length, polylines: restored.polylines.length, splines: restored.splines.length });
      await reopenDesign();
      const marks = await Promise.all(KINDS.flatMap((k) => saved[k].map((e) => marksOf(page, e.id))));
      check("backup: and the app draws all six of them again", marks.length === 6 && marks.every((n) => n > 0), marks);
      await shot(page, vp.name, "07-after-restore.png", "the design after the restore: the objects are drawn again");
    });
  },
};

// ---- the run -----------------------------------------------------------------------------------------------------------------------------------
async function withBreak(name, body) {
  if (!red) return body();
  const b = BREAKS[name], file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${name}: the break must match exactly once in ${b.file}, found ${count}`);
  try {
    writeFileSync(file, text.replace(b.from, () => b.to));
    await new Promise((r) => setTimeout(r, 2500)); // the dev server reloads the module
    return await body();
  } finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}

const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const name of scenarios) {
    await withBreak(name, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/${name}`, viewport: vp, scenario: name, ...(red ? { break: BREAKS[name].what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check, finish: done } = checker(evidence, run);
        try {
          await SCENARIOS[name]({ page, vp, check, keepFile: (file, bytes, what) => keep(vp, file, bytes, what) });
        } catch (e) {
          if (process.env.JOURNEY_DEBUG) console.log(e.stack);
          check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false);
        }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}`);
        await context.close();
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!scenarios.every((s) => evidence.checks.some((c) => c.run.endsWith("/" + s) && !c.ok))) throw new Error("a break was not caught by its scenario"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
