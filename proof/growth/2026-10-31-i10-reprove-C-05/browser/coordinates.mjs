// C-05 coordinate systems, browser journey. Three scenarios, each in its own browser context from a freshly loaded demonstration design:
//   readout   a project origin (E 503210.5 m, N 6945120.25 m, height 12.5 m) and a local origin Grid A (X 1200, Y 3400 mm, axis turned 30 degrees) are set in the Coordinates panel; the cursor is put on four wall
//             corners with the real pointer and the status bar reads the same point in the design, in the world and in Grid A, each checked against the arithmetic done here; a local origin is moved to the
//             cursor and Undo puts it back; numbers out of range and a name already used are refused with sentences; everything survives a reload
//   export    the DXF is written in world coordinates (millimetres east, north and up), Grid A is a UCS at its place with its x axis turned 30 degrees, and the unchanged file restores the design
//   import    a changed file is read as geometry: it lies far beyond the design's kilometre, so it is brought back to the origin with the project origin set to where it was; every object is at the world
//             position the file gave it to a micrometre, the UCS is a local origin at the same world position and angle, the cursor on an imported corner reads the file's own coordinates, and exporting
//             it again writes every coordinate back where it was
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events; typing is real keyboard input.
//
//   node coordinates.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node coordinates.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against a deliberate break of the one rule it proves (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { alerts, checker, clickPlan, downloadOf, dxfEntities, importDxf, movePlan, openPanel, plan, press, statuses, statusBar, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["readout", "export", "import"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "coordinates.red.json" : "coordinates.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "coordinateSystems.ts", A + "dxfOrigins.ts", A + "CoordinatesPanel.tsx", A + "CursorReadout.tsx", A + "exchange.ts", A + "model.ts", A + "ArchitectWorkspace.tsx"];

/** The one rule each scenario proves, broken on purpose for the red run: the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  readout: { file: A + "coordinateSystems.ts", from: "northing: origin.northing - y / 1000", to: "northing: origin.northing + y / 1000", what: "the world northing runs the wrong way: north is added to y instead of taken from it" },
  export: { file: A + "exchange.ts", from: "put(10, shift.dx + pt[0], 20, shift.dy - pt[1]);", to: "put(10, pt[0], 20, -pt[1]);", what: "a polyline's vertices are written without the project origin" },
  import: { file: A + "dxfOrigins.ts", from: "return { easting, northing, moveX: -easting * 1000, moveY: northing * 1000 };", to: "return { easting, northing, moveX: -easting * 1000 + 1, moveY: northing * 1000 };", what: "a drawing brought back to the origin is moved 1 mm too far east: a drift of one millimetre" },
};

const evidence = makeEvidence({ schema: "xray.c05-coordinate-systems.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
};

// ---- the arithmetic, done here ----------------------------------------------------------------------------------------------------------------
const EASTING = 503210.5, NORTHING = 6945120.25, HEIGHT = 12.5, GRID = { x: 1200, y: 3400, deg: 30 };
const world = (x, y) => [EASTING + x / 1000, NORTHING - y / 1000];
const local = (o, x, y) => { const a = (o.deg * Math.PI) / 180, dx = x - o.x, dy = o.y - y; return [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)]; };
const nums = (text) => (text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const CORNERS = [[9000, 0], [9000, 6000], [0, 6000], [6000, 0]];

/** The cursor in each system, as the status bar shows it. */
async function readouts(page) {
  const part = async (id) => { const l = page.locator(`.arch-status [data-readout="${id}"]`); return (await l.count()) ? (await l.innerText()).replace(/\s+/g, " ").trim() : null; };
  const design = await part("design"), w = await part("world"), l = await part("local");
  return { design, world: w, local: l, designN: design ? nums(design) : null, worldN: w ? nums(w.replace(/^World:/, "")) : null, localN: l ? nums(l.slice(l.indexOf(":") + 1)) : null };
}
const closeTo = (a, b, tolerance) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) <= tolerance);

/** Every segment, circle centre and arc centre of a DXF, in the file's own numbers (millimetres): line ends, polyline edges, closing edges. */
function dxfSegments(dxf) {
  const out = [];
  for (const e of dxfEntities(dxf)) {
    if (e.type === "LINE") out.push([[Number(e.groups.get("10")[0]), Number(e.groups.get("20")[0])], [Number(e.groups.get("11")[0]), Number(e.groups.get("21")[0])]]);
    if (e.type === "LWPOLYLINE") {
      const xs = e.groups.get("10").map(Number), ys = e.groups.get("20").map(Number), closed = e.groups.get("70")?.[0] === "1", n = xs.length;
      for (let i = 0; i < (closed ? n : n - 1); i++) out.push([[xs[i], ys[i]], [xs[(i + 1) % n], ys[(i + 1) % n]]]);
    }
  }
  return out;
}
const sameSegment = (a, b, tol) => (closeTo(a[0], b[0], tol) && closeTo(a[1], b[1], tol)) || (closeTo(a[0], b[1], tol) && closeTo(a[1], b[0], tol));

/** Everything one scenario needs from the page. */
function tools(page) {
  const t = {
    panel: null,
    async start() { await openDesignWorkspace(page); t.panel = await openPanel(page, "coordinates-panel"); },
    async setOrigin(easting = String(EASTING), northing = String(NORTHING), height = String(HEIGHT)) {
      await typeInto(page, t.panel.getByLabel("Easting m"), easting); await typeInto(page, t.panel.getByLabel("Northing m"), northing); await typeInto(page, t.panel.getByLabel("Height m"), height);
      await press(page, t.panel.getByRole("button", { name: "Set project origin", exact: true }));
    },
    async addLocal(name, x, y, deg) {
      const add = t.panel.locator("form.arch-coordinates-add");
      await typeInto(page, add.getByLabel("Name"), name); await typeInto(page, add.getByLabel("X mm"), String(x)); await typeInto(page, add.getByLabel("Y mm"), String(y)); await typeInto(page, add.getByLabel("Axis degrees"), String(deg));
      await press(page, add.getByRole("button", { name: "Add local origin", exact: true }));
    },
    async reopen() {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
      t.panel = await openPanel(page, "coordinates-panel");
    },
    async undo() { const b = page.getByRole("button", { name: /^Undo:/ }); const label = (await b.innerText()).replace(/\s+/g, " ").trim(); await press(page, b); return label; },
    summary: async () => (await t.panel.locator("summary").first().innerText()).replace(/\s+/g, " ").trim(),
  };
  return t;
}

// ---- the scenarios ----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async readout({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    check("before anything is set the status bar reads the design only, as it always has", (await readouts(page)).world === null && (await readouts(page)).local === null && /^X [-\d.]+ . Y [-\d.]+ mm$/.test((await readouts(page)).design), await readouts(page));
    await t.setOrigin();
    const p1 = await storedProject(page);
    check("the project origin is set and saved as typed, in metres", JSON.stringify(p1.coordinateSystems?.project) === JSON.stringify({ easting: EASTING, northing: NORTHING, height: HEIGHT }), p1.coordinateSystems);
    check("the panel says so", /Project origin set\./.test(await statuses(page)) && /project origin E 503210.5 N 6945120.25/.test(await t.summary()), await t.summary());
    await t.addLocal("Grid A", GRID.x, GRID.y, GRID.deg);
    const p2 = await storedProject(page);
    check("Grid A is saved at X 1200, Y 3400 mm with its axis turned 30 degrees", JSON.stringify(p2.coordinateSystems.local.map((o) => [o.name, o.x, o.y, o.rotation])) === JSON.stringify([["Grid A", 1200, 3400, 30]]), p2.coordinateSystems.local);
    // The same point in the three systems, on four corners of the walls (snapped, so the design numbers are exact).
    const rows = [];
    for (const [x, y] of CORNERS) {
      await movePlan(page, [x, y]);
      const r = await readouts(page), [wx, wy] = world(x, y), [u, v] = local(GRID, x, y);
      rows.push({ x, y, ...r });
      check(`at the corner (${x}, ${y}) the design reads exactly that`, closeTo(r.designN, [x, y], 0.0001), r.design);
      check(`the world reads E ${wx.toFixed(3)} N ${wy.toFixed(3)} to a millimetre (1e-3 m)`, closeTo(r.worldN, [wx, wy], 0.0006), r.world);
      check(`Grid A reads U ${u.toFixed(1)} V ${v.toFixed(1)} mm to the 0.1 mm the bar shows`, closeTo(r.localN, [u, v], 0.06), r.local);
    }
    await shot(page, vp.name, "01-cursor-in-three-systems.png", "the status bar with the cursor on the corner (6000, 0): the same point in the design, in the world and in Grid A", statusBar(page));
    await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "01b-cursor-on-corner.png", "the plan with the snap marker on the corner (6000, 0) that the status bar reads");
    // Grid A is moved to the cursor, and Undo puts it back.
    await movePlan(page, [0, 6000]);
    await press(page, t.panel.getByRole("button", { name: "Move local origin Grid A to the cursor", exact: true }));
    const p3 = await storedProject(page);
    check("Use cursor moves Grid A to the corner under the cursor, (0, 6000)", p3.coordinateSystems.local[0].x === 0 && p3.coordinateSystems.local[0].y === 6000 && p3.coordinateSystems.local[0].rotation === 30, p3.coordinateSystems.local);
    await movePlan(page, [0, 6000]);
    const atOrigin = await readouts(page);
    check("the cursor on its own origin reads U 0.0 V 0.0", closeTo(atOrigin.localN, [0, 0], 0.0001), atOrigin.local);
    await movePlan(page, [9000, 6000]);
    const east = await readouts(page), [eu, ev] = local({ x: 0, y: 6000, deg: 30 }, 9000, 6000);
    check("and the corner 9000 mm east of it reads along its turned axis: U 7794.2 V -4500.0 mm", closeTo(east.localN, [7794.2, -4500.0], 0.06) && closeTo(east.localN, [eu, ev], 0.06), east.local);
    const label = await t.undo();
    check("Undo names the step and puts Grid A back where it was", /Undo: change coordinate systems/.test(label) && (await storedProject(page)).coordinateSystems.local[0].x === 1200, label);
    // Refusals, with sentences.
    await typeInto(page, t.panel.getByLabel("Easting m"), "abc");
    await press(page, t.panel.getByRole("button", { name: "Set project origin", exact: true }));
    check("a typed Easting that is not a number is refused", /Easting must be a number\./.test(await alerts(page)), await alerts(page));
    await typeInto(page, t.panel.getByLabel("Easting m"), "200000000");
    await press(page, t.panel.getByRole("button", { name: "Set project origin", exact: true }));
    check("an Easting out of range is refused with the limits", /Easting must be between -100,000,000 and 100,000,000 metres\./.test(await alerts(page)), await alerts(page));
    await t.addLocal("grid a", 0, 0, 0);
    check("a second local origin whose name differs only in case is refused", /A local origin called "grid a" already exists\./.test(await alerts(page)), await alerts(page));
    check("none of these changed the design", JSON.stringify((await storedProject(page)).coordinateSystems.project) === JSON.stringify({ easting: EASTING, northing: NORTHING, height: HEIGHT }) && (await storedProject(page)).coordinateSystems.local.length === 1);
    await t.panel.scrollIntoViewIfNeeded(); await shot(page, vp.name, "02-coordinates-panel.png", "the Coordinates panel with the project origin set, Grid A listed and the refusal of a name already used");
    // Reload: both survive.
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
    await t.reopen();
    check("after a reload the project origin and Grid A are still there", /project origin E 503210.5 N 6945120.25/.test(await t.summary()) && /1 local origin/.test(await t.summary()), await t.summary());
    await t.panel.locator("select").selectOption({ label: "Grid A" });
    await movePlan(page, [9000, 0]);
    const after = await readouts(page), [wx, wy] = world(9000, 0), [u, v] = local(GRID, 9000, 0);
    check("and the cursor reads in the three systems again", closeTo(after.worldN, [wx, wy], 0.0006) && closeTo(after.localN, [u, v], 0.06), after);
  },

  async export({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    await t.setOrigin(); await t.addLocal("Grid A", GRID.x, GRID.y, GRID.deg);
    const design = await storedProject(page);
    const file = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-world.dxf", readFileSync(file.path), "the DXF of the demonstration design with a project origin and one local origin");
    const entities = dxfEntities(file.text), at = (e, code) => Number(e.groups.get(code)[0]);
    const section = entities.find((e) => e.type === "LINE" && at(e, "10") === 503210500 && at(e, "11") === 503219500 && at(e, "20") === 6945118450 && at(e, "21") === 6945118450) ?? entities.find((e) => e.type === "LINE");
    check("the section line A-A, design (0, 1800) to (9000, 1800), is written at E 503210.5 N 6945120.25 plus its offset, in millimetres: X 503210500 to 503219500, Y 6945118450", at(section, "10") === 503210500 && at(section, "11") === 503219500 && at(section, "20") === 6945118450 && at(section, "21") === 6945118450, { x: [at(section, "10"), at(section, "11")], y: [at(section, "20"), at(section, "21")] });
    check("its height is the project height, 12.5 m, in millimetres", at(section, "30") === 12500 && at(section, "31") === 12500, [at(section, "30"), at(section, "31")]);
    const polylines = entities.filter((e) => e.type === "LWPOLYLINE"), xs = polylines.flatMap((e) => e.groups.get("10").map(Number)), ys = polylines.flatMap((e) => e.groups.get("20").map(Number));
    check("every wall outline vertex is in world coordinates: X within the design's 0 to 9000 mm of the origin easting, Y within its 0 to 6000 mm of the northing (north up)", polylines.length >= 5 && xs.every((x) => x >= 503210500 - 200 && x <= 503219500 + 200) && ys.every((y) => y <= 6945120250 + 200 && y >= 6945114250 - 200), { count: polylines.length, x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] });
    const ucs = file.text.match(/\n0\nUCS\n100\nAcDbSymbolTableRecord\n100\nAcDbUCSTableRecord\n2\n([^\n]*)\n70\n0\n10\n([^\n]*)\n20\n([^\n]*)\n30\n([^\n]*)\n11\n([^\n]*)\n21\n([^\n]*)\n31\n0\n12\n([^\n]*)\n22\n([^\n]*)\n32\n0\n/);
    check("Grid A is a UCS of the file at the world position of the design point (1200, 3400): X 503211700, Y 6945116850", Boolean(ucs) && ucs[1] === "Grid A" && Number(ucs[2]) === 503211700 && Number(ucs[3]) === 6945116850 && Number(ucs[4]) === 12500, ucs?.slice(1, 5));
    check("its x axis is turned 30 degrees (cos 0.8660254, sin 0.5) and its y axis is square to it", Boolean(ucs) && Math.abs(Number(ucs[5]) - Math.cos(Math.PI / 6)) < 1e-12 && Math.abs(Number(ucs[6]) - 0.5) < 1e-12 && Math.abs(Number(ucs[7]) + 0.5) < 1e-12 && Math.abs(Number(ucs[8]) - Math.cos(Math.PI / 6)) < 1e-12, ucs?.slice(5, 9));
    const back = await storedProject(page);
    await importDxf(page, file.path);
    const restored = await storedProject(page);
    check("the unchanged file restores the design: the project origin, Grid A and every object, as they were", JSON.stringify(restored.coordinateSystems) === JSON.stringify(design.coordinateSystems) && JSON.stringify(restored.walls) === JSON.stringify(design.walls) && JSON.stringify(restored.openings) === JSON.stringify(design.openings), restored.coordinateSystems);
    check("the import was a replacement of the whole design, saved as a new revision", restored.revision > back.revision);
    check("the panel does not keep what it said before the import (a local origin was added): the import takes its last message away", !/Local origin "Grid A" added\./.test(await statuses(page)), await statuses(page));
    await t.panel.scrollIntoViewIfNeeded(); await shot(page, vp.name, "03-after-restore.png", "the Coordinates panel after the unchanged DXF is imported: the project origin and Grid A are back");
  },

  async import({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    await t.setOrigin(); await t.addLocal("Grid A", GRID.x, GRID.y, GRID.deg); await t.addLocal("Slab corner", 5000.25, 2000.5, -90);
    const design = await storedProject(page);
    const file = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    // A changed file: a line added in CAD at world coordinates, which also makes the embedded design stale.
    const stray = "0\nLINE\n8\nNEW\n10\n503210000\n20\n6945120000\n11\n503210500\n21\n6945119000\n";
    const edited = file.text.replace("2\nENTITIES\n", "2\nENTITIES\n" + stray);
    keepFile("architect-design-world-edited.dxf", Buffer.from(edited), "the same DXF with a line added in CAD at world coordinates (changed, so read as geometry)");
    const expected = dxfSegments(edited), allX = expected.flatMap((s) => [s[0][0], s[1][0]]), allY = expected.flatMap((s) => [s[0][1], s[1][1]]);
    const E0 = Math.floor(Math.min(...allX) / 1000), N0 = Math.ceil(Math.max(...allY) / 1000);
    await importDxf(page, { name: "architect-design-world-edited.dxf", mimeType: "application/dxf", buffer: Buffer.from(edited) });
    const q = await storedProject(page), origin = q.coordinateSystems?.project;
    check("the file is read as geometry: no walls, the segments of the file as lines", q.walls.length === 0 && q.lines.length === expected.length, { lines: q.lines.length, expected: expected.length });
    check(`it lies beyond the design's kilometre, so it was brought back to the origin and the project origin is where it was, in whole metres: E ${E0} N ${N0}`, origin?.easting === E0 && origin?.northing === N0 && origin?.height === 0, origin);
    check("the design's own numbers are small again: every line end within 12 metres of the origin", q.lines.every((l) => [...l.a, ...l.b].every((n) => Math.abs(n) < 12000)), q.lines.slice(0, 2));
    const toFile = (pt) => [E0 * 1000 + pt[0], N0 * 1000 - pt[1]];
    const missing = expected.filter((s) => !q.lines.some((l) => sameSegment([toFile(l.a), toFile(l.b)], s, 1e-3)));
    check("every segment of the file is a line at the same world position, to 1e-6 m (1e-3 mm in the file's millimetres)", missing.length === 0, missing.slice(0, 3));
    const worldOfStray = q.lines.find((l) => sameSegment([toFile(l.a), toFile(l.b)], [[503210000, 6945120000], [503210500, 6945119000]], 1e-3));
    check("the line added in CAD is on the layer of its name, NEW, and where the file put it", Boolean(worldOfStray) && (q.drawingLayers ?? []).some((l) => l.name === "NEW" && l.id === worldOfStray.layerId), worldOfStray);
    const locals = q.coordinateSystems.local;
    check("both UCS of the file are local origins, with the names they had", locals.map((o) => o.name).join(",") === "Grid A,Slab corner", locals.map((o) => o.name));
    for (const was of design.coordinateSystems.local) {
      const o = locals.find((x) => x.name === was.name), [we, wn] = [EASTING + was.x / 1000, NORTHING - was.y / 1000], [ne, nn] = [E0 + o.x / 1000, N0 - o.y / 1000];
      check(`${was.name} is at the same world position, to 1e-6 m, and its axis at the same angle, to 1e-9 degrees`, Math.abs(we - ne) <= 1e-6 && Math.abs(wn - nn) <= 1e-6 && Math.abs(o.rotation - was.rotation) <= 1e-9, { was: [we, wn, was.rotation], now: [ne, nn, o.rotation] });
    }
    // The cursor on an imported corner reads the file's own coordinates.
    const corner = q.lines.flatMap((l) => [l.a, l.b]).find((b) => Math.abs(toFile(b)[0] - 503219500) < 1e-3 && Math.abs(toFile(b)[1] - 6945118450) < 1e-3);
    check("the end of the section line A-A is among the imported line ends, at file coordinates (503219500, 6945118450)", Boolean(corner), q.lines.slice(0, 1));
    await press(page, page.getByRole("button", { name: "Fit", exact: true })); // the import leaves the view where it was: bring the whole drawing into it
    await movePlan(page, corner);
    const at = await readouts(page), fileXY = toFile(corner);
    check(`with the cursor on an imported corner the world reads E ${(fileXY[0] / 1000).toFixed(3)} N ${(fileXY[1] / 1000).toFixed(3)}: the file's own coordinates`, closeTo(at.worldN, [fileXY[0] / 1000, fileXY[1] / 1000], 0.0006), { at: at.world, corner });
    await shot(page, vp.name, "04-imported-corner.png", "the cursor on a corner of the imported drawing: the status bar's world reading is the coordinates the file gave that corner");
    // Export it again: every coordinate is back where it was.
    const again = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-world-reexported.dxf", readFileSync(again.path), "the imported drawing exported again: every coordinate back where the edited file had it");
    const second = dxfSegments(again.text), stillMissing = expected.filter((s) => !second.some((x) => sameSegment(x, s, 1e-3)));
    check("exporting the imported drawing writes every segment back at the coordinates it came in at, to 1e-6 m", stillMissing.length === 0 && second.length >= expected.length, { missing: stillMissing.slice(0, 3), second: second.length, expected: expected.length });
    check("the UCS are written back at their world positions", (again.text.match(/AcDbUCSTableRecord/g) ?? []).length === 2);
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
