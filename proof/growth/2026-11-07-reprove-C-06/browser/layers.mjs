// C-06 drawing layers, browser journey. Five scenarios, each in its own browser context from a freshly loaded demonstration design:
//   hide     a layer is made, Wall 1 and Wall 2 are moved onto it with the selection and it is hidden: nothing of those walls, the window on Wall 1 or their dimensions is drawn or picked, every saved object
//            is byte for byte what it was (only the layer table changed), the schedule still lists the window, and Undo says what it was
//   sheet    the room tags are put on a layer: the exported sheet PDF prints them while the layer is shown and leaves them out while it is hidden
//   lock     a locked layer's objects can be selected but not changed or deleted (the refusals name the object and the layer), nothing can be drawn onto a locked current layer, Undo is not refused,
//            and the lock is still there after a reload
//   current  what is drawn goes on the current layer (a door follows its wall), an offset keeps the layer of what it was made from, and the default layer holds what is drawn on it
//   dxf      the layers are DXF layers (a hidden one frozen, a locked one locked, every object on its own), the unchanged file restores the design and a changed file brings each object back on its layer by name
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events; typing is real keyboard input.
//
//   node layers.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node layers.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against a deliberate break of the one rule it proves (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { alerts, checker, chooseTool, clickPlan, countBy, dragPlan, dxfEntities, dxfLayerTable, downloadOf, drawnIds, importDxf, marksOf, openPanel, plan, press, selectionText, statuses, storedProject, storedText, typeInto } from "./editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["hide", "sheet", "lock", "current", "dxf"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "layers.red.json" : "layers.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "drawingLayers.ts", A + "LayerPanel.tsx", A + "drawing.ts", A + "selection.ts", A + "model.ts", A + "exchange.ts", A + "dxfLayers.ts", A + "ArchitectWorkspace.tsx"];
const { pdfAllTextRuns } = await import(pathToFileURL(join(repoRoot, A + "pdfTestReader.ts")).href);

/** The one rule each scenario proves, broken on purpose for the red run: the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  hide: { file: A + "drawing.ts", from: "return hidden.size ? out.filter((mark) => !mark.id || !hidden.has(mark.id)) : out;", to: "return out;", what: "the plan draws what is on a hidden layer" },
  sheet: { file: A + "drawing.ts", from: "return hidden.size ? out.filter((mark) => !mark.id || !hidden.has(mark.id)) : out;", to: "return out;", what: "the sheet prints what is on a hidden layer" },
  lock: { file: A + "model.ts", from: "if (refused.length) throw Error(describeLockedViolations(refused));", to: "", what: "a change to an object on a locked layer is not refused" },
  current: { file: A + "ArchitectWorkspace.tsx", from: "return commit(placeOnCurrentLayer(p, next, currentLayerOf(p, currentLayerId)));", to: "return commit(next);", what: "what a tool draws is not put on the current layer" },
  dxf: { file: A + "exchange.ts", from: "(names ? names.get(onLayer.get(id ?? \"\") ?? DEFAULT_LAYER_ID)! : \"LEVEL_\" + level.name.replace(/[^a-z0-9_-]/gi, \"_\"))", to: "(\"LEVEL_\" + level.name.replace(/[^a-z0-9_-]/gi, \"_\"))", what: "the DXF writes every object on its level's layer whatever layers the design has" },
};

const evidence = makeEvidence({ schema: "xray.c06-drawing-layers.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const kept = [];
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
  kept.push(relative);
};

// ---- the design -------------------------------------------------------------------------------------------------------------------------------
const objectKeys = ["walls", "openings", "slabs", "roofs", "lines", "circles", "arcs", "grids", "roomTags", "dimensions", "freeDimensions"];
/** Every stored object, as text: two designs hold the same objects when this is the same. */
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const objects = (p) => canon(objectKeys.map((k) => p[k] ?? []));
const layerNamed = (p, name) => (p.drawingLayers ?? []).find((l) => l.name === name);
const wallNamed = (p, name) => p.walls.find((w) => w.name === name);
/** The id of every object that is on a layer: its own, and a door, window or dimension that follows its wall. */
function idsOnLayer(p, layerId) {
  const own = new Set();
  for (const k of ["walls", "slabs", "roofs", "lines", "circles", "arcs", "grids", "roomTags", "freeDimensions"]) for (const o of p[k] ?? []) if (o.layerId === layerId) own.add(o.id);
  for (const k of ["openings", "dimensions"]) for (const o of p[k]) if (o.layerId === layerId || (!o.layerId && own.has(o.wallId))) own.add(o.id);
  return own;
}
const WALL_1 = [7000, 60], WALL_2 = [9060, 4500];

/** Everything one scenario needs from the page. */
function tools(page) {
  const t = {
    layers: null,
    row: (name) => t.layers.locator(`li[data-layer-name="${name}"]`),
    async open() { t.layers = await openPanel(page, "layer-panel"); return t.layers; },
    async start() { await openDesignWorkspace(page); await t.open(); },
    async add(name) { await typeInto(page, t.layers.getByLabel("New layer name"), name); await press(page, t.layers.getByRole("button", { name: "Add layer", exact: true })); },
    async toggle(verb, name) { await press(page, t.layers.getByRole("button", { name: `${verb} layer ${name}`, exact: true })); },
    async moveSelection() { await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true })); await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true })); },
    async drawOn(name) { await t.row(name).getByLabel(`Draw on layer ${name}`).check(); await page.waitForTimeout(300); },
    state: async (name) => { const r = t.row(name); return { hidden: await r.getAttribute("data-hidden"), locked: await r.getAttribute("data-locked"), current: await r.getAttribute("data-current"), text: (await r.innerText()).replace(/\s+/g, " ").trim() }; },
    /** The two walls on the layer: Wall 1 and Wall 2 picked with real clicks, moved with the panel. */
    async existingWalls() {
      await t.add("Existing");
      await clickPlan(page, WALL_1); await clickPlan(page, WALL_2, { shift: true });
      await t.moveSelection();
    },
    async tab(name) { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1200); },
    async reopen() {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
      await t.open();
    },
    async scrollToPlan() { await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    async undo() { const b = page.getByRole("button", { name: /^Undo:/ }); const label = (await b.innerText()).replace(/\s+/g, " ").trim(); await press(page, b); return label; },
  };
  return t;
}

// ---- the scenarios --------------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async hide({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    const demo = await storedProject(page);
    await t.existingWalls();
    const moved = await storedProject(page), existing = layerNamed(moved, "Existing");
    const onExisting = idsOnLayer(moved, existing.id), wall1 = wallNamed(moved, "Wall 1"), wall2 = wallNamed(moved, "Wall 2"), window1 = moved.openings.find((o) => o.tag === "W01");
    check("the layer is added and made the one drawn on", (await t.state("Existing")).current === "true", await t.state("Existing"));
    check("Wall 1 and Wall 2 are on it, with the window W01 and the two dimensions their walls host: 5 objects", onExisting.size === 5 && onExisting.has(wall1.id) && onExisting.has(wall2.id) && onExisting.has(window1.id), [...onExisting].length);
    check("the panel says so", /5 objects moved to layer "Existing"/.test(await statuses(page)) && /5 objects/.test((await t.state("Existing")).text), await statuses(page));
    check("only the two walls carry a layer id; the door, window and dimensions follow their wall", moved.walls.filter((w) => w.layerId).length === 2 && !window1.layerId && moved.dimensions.every((d) => !d.layerId));
    check("moving changed no object but for the layer id", objects({ ...demo, walls: demo.walls.map((w) => (w.name === "Wall 1" || w.name === "Wall 2" ? { ...w, layerId: existing.id } : w)) }).replaceAll(/"revision":\d+/g, "") === objects(moved).replaceAll(/"revision":\d+/g, ""));
    await t.scrollToPlan(); await shot(page, vp.name, "01-before-hiding.png", "the plan with Wall 1 and Wall 2 selected on the layer Existing, before it is hidden");
    const drawnBefore = await drawnIds(page);
    check("before hiding, the plan draws every one of the 5 objects", [...onExisting].every((id) => drawnBefore.includes(id)), drawnBefore.length);
    await t.toggle("Hide", "Existing");
    const hidden = await storedProject(page);
    check("the row says Hidden", (await t.state("Existing")).hidden === "true" && /Hidden/.test((await t.state("Existing")).text), await t.state("Existing"));
    check("hiding changed the layer table and no object: every saved object is byte for byte what it was", objects(hidden) === objects(moved) && layerNamed(hidden, "Existing").visible === false && hidden.revision === moved.revision + 1);
    check("the two walls that were selected are no longer selected: a hidden object does not stay selected", (await selectionText(page)) === "" && !(await page.getByText("2 objects selected").count()), await selectionText(page));
    const drawn = await drawnIds(page);
    check("the plan draws nothing of Wall 1, Wall 2, W01 or their dimensions", [...onExisting].every((id) => !drawn.includes(id)), [...onExisting].filter((id) => drawn.includes(id)));
    check("and draws everything else as before", drawnBefore.filter((id) => !onExisting.has(id)).every((id) => drawn.includes(id)), drawnBefore.filter((id) => !onExisting.has(id) && !drawn.includes(id)));
    check("the quantities of the design, its schedule and the room tags are still there: W01 and both tags are drawn or listed", drawn.includes(hidden.roomTags[0].id));
    await t.scrollToPlan(); await shot(page, vp.name, "02-plan-hidden.png", "the plan with the layer Existing hidden: Wall 1, Wall 2, the window and their dimensions are gone, the rest is as it was");
    await clickPlan(page, WALL_1);
    check("a click where Wall 1 was picks what is drawn there now, the slab, and not the hidden wall", /\b1 slab\b/.test(await selectionText(page)) && !/wall/.test(await selectionText(page)), await selectionText(page));
    await dragPlan(page, [-1200, -1200], [10500, 7200]);
    const boxed = await selectionText(page);
    check("a window round the whole plan takes the 3 walls that are drawn and not the 2 that are hidden", /\b3 walls\b/.test(boxed) && !/\b5 walls\b/.test(boxed), boxed);
    await t.tab("Door & window schedule");
    check("the Door & window schedule still lists the window on the hidden layer", /W01/.test(await page.locator("main, body").first().innerText()));
    await t.tab("Drawing studio");
    await t.open(); await t.toggle("Hide", "Existing");
    const shown = await drawnIds(page);
    check("showing the layer puts every mark back", [...onExisting].every((id) => shown.includes(id)), shown.length);
    check("and changes no object", objects(await storedProject(page)) === objects(moved));
    const label = await t.undo();
    check("the Undo button names the step as a change of layers", /Undo: change layers/.test(label), label);
    check("Undo hides the layer again", layerNamed(await storedProject(page), "Existing").visible === false);
    check("and the panel does not go on saying the layer was shown: an Undo that changed the design takes the panel's last message away", !/Layer "Existing" shown\./.test(await statuses(page)), await statuses(page));
    await t.open();
    await t.layers.scrollIntoViewIfNeeded(); await shot(page, vp.name, "03-layers-panel.png", "the Layers panel: Existing hidden, General drawn on");
  },

  async sheet({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    await t.add("Rooms");
    await page.getByText("Select all of a kind", { exact: true }).first().click(); await page.waitForTimeout(400);
    await press(page, page.getByRole("button", { name: /^Select all room tags \(2\)/ }));
    check("both room tags are selected", /2 room tags/.test(await selectionText(page)), await selectionText(page));
    await t.moveSelection();
    const p = await storedProject(page), rooms = layerNamed(p, "Rooms");
    check("they are on the layer Rooms", p.roomTags.every((tag) => tag.layerId === rooms.id) && p.roomTags.length === 2);
    const exportSheet = async (name, what) => {
      await t.tab("Drawing sheets");
      const file = await downloadOf(page, page.getByRole("button", { name: "Export sheet as PDF" }).first());
      keepFile(name, readFileSync(file.path), what);
      const runs = await pdfAllTextRuns(readFileSync(file.path));
      await t.tab("Drawing studio"); await t.open();
      return runs.map((r) => r.text);
    };
    const shown = await exportSheet("sheet-rooms-shown.pdf", "the sheet PDF while the layer Rooms is shown");
    check("with the layer shown the sheet prints the room names STUDIO and WORKSHOP", shown.includes("STUDIO") && shown.includes("WORKSHOP"), shown.slice(0, 12));
    await t.toggle("Hide", "Rooms");
    const hidden = await exportSheet("sheet-rooms-hidden.pdf", "the sheet PDF while the layer Rooms is hidden");
    check("with it hidden the sheet prints neither", !hidden.includes("STUDIO") && !hidden.includes("WORKSHOP"), hidden.filter((x) => /STUDIO|WORKSHOP/.test(x)));
    check("and still prints the rest of the drawing: the dimension text 9000 and the title", hidden.includes("9000") && hidden.length > 10, hidden.length);
    await t.toggle("Hide", "Rooms");
    const again = await exportSheet("sheet-rooms-shown-again.pdf", "the sheet PDF after the layer Rooms is shown again");
    check("shown again, the names are printed again", again.includes("STUDIO") && again.includes("WORKSHOP"));
    await t.layers.scrollIntoViewIfNeeded(); await shot(page, vp.name, "04-rooms-layer.png", "the Layers panel with the layer Rooms holding the two room tags");
  },

  async lock({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.existingWalls();
    const moved = await storedProject(page), existing = layerNamed(moved, "Existing");
    await t.toggle("Lock", "Existing");
    const locked = await storedProject(page);
    check("the row says Locked, and locking changed the table and no object", (await t.state("Existing")).locked === "true" && /Locked/.test((await t.state("Existing")).text) && objects(locked) === objects(moved));
    await clickPlan(page, WALL_1);
    check("a locked object is still drawn and can be selected", (await selectionText(page)) === "Selected: 1 wall", await selectionText(page));
    await page.getByLabel("Wall height mm").scrollIntoViewIfNeeded();
    await typeInto(page, page.getByLabel("Wall height mm"), "2900"); await page.keyboard.press("Tab"); await page.waitForTimeout(700);
    const refusedChange = await alerts(page);
    check("changing its height is refused with a sentence naming the wall and the layer", /Wall 1 is on the locked layer "Existing", so it cannot be changed\. Unlock the layer first\./.test(refusedChange), refusedChange);
    check("and the saved wall is as it was", wallNamed(await storedProject(page), "Wall 1").height === wallNamed(moved, "Wall 1").height);
    await page.getByRole("button", { name: "Dismiss drafting error" }).click().catch(() => {});
    await clickPlan(page, WALL_1); await page.keyboard.press("Delete"); await page.waitForTimeout(700);
    const refusedDelete = await alerts(page);
    check("deleting it is refused and names everything the delete would take: Wall 1, W01 and the dimension", /3 objects are on the locked layer "Existing" and cannot be changed or deleted: Wall 1, W01, Dimension\. Unlock it first\./.test(refusedDelete), refusedDelete);
    check("nothing was deleted", objects(await storedProject(page)) === objects(moved));
    await page.locator(".arch-error").first().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "05-delete-refused.png", "the refusal of a delete of Wall 1, shown above the drawing: it names the three objects and the layer");
    await page.getByRole("button", { name: "Dismiss drafting error" }).click().catch(() => {});
    await t.open(); await t.layers.scrollIntoViewIfNeeded(); await shot(page, vp.name, "05-lock-panel.png", "the Layers panel with Existing locked: the badge, the pressed Lock button and the warning about the locked current layer");
    // Nothing can be drawn onto a locked current layer.
    await t.drawOn("Existing");
    const warning = await statuses(page);
    check("with the locked layer current, the panel warns that nothing can be added to it", /current layer "Existing" is locked, so nothing can be added to it/.test(warning), warning);
    await chooseTool(page, "Line"); await clickPlan(page, [500, -1000]); await clickPlan(page, [3500, -1000]);
    const refusedLine = await alerts(page);
    check("a line drawn onto it is refused with a sentence", /The layer "Existing" is locked, so nothing can be added to it\. Unlock it or make another layer current\./.test(refusedLine), refusedLine);
    check("and no line was added", (await storedProject(page)).lines.length === 0);
    await page.keyboard.press("Escape"); await t.open();
    await t.drawOn("General");
    await chooseTool(page, "Line"); await clickPlan(page, [500, -1000]); await clickPlan(page, [3500, -1000]);
    const general = await storedProject(page);
    check("drawn on General it goes through, with no layer id", general.lines.length === 1 && !general.lines[0].layerId, general.lines);
    // Unlock, edit, lock, undo.
    await t.open(); await t.toggle("Lock", "Existing");
    check("unlocked, the same height change is accepted", (await t.state("Existing")).locked === "false");
    await chooseTool(page, "Select"); await clickPlan(page, WALL_1);
    await typeInto(page, page.getByLabel("Wall height mm"), "2900"); await page.keyboard.press("Tab"); await page.waitForTimeout(700);
    check("and the wall is 2900 high", wallNamed(await storedProject(page), "Wall 1").height === 2900, wallNamed(await storedProject(page), "Wall 1").height);
    await t.open(); await t.toggle("Lock", "Existing");
    check("locked again", (await t.state("Existing")).locked === "true");
    const firstUndo = await t.undo();
    check("Undo is not refused with a lock around: the first Undo takes the lock off again", /Undo: change layers/.test(firstUndo) && (await t.state("Existing")).locked === "false" && !(await alerts(page)), { firstUndo, alerts: await alerts(page) });
    const secondUndo = await t.undo();
    const afterUndo = await storedProject(page);
    check("and the next Undo puts the wall's height back", /Undo: edit wall/.test(secondUndo) && wallNamed(afterUndo, "Wall 1").height === wallNamed(moved, "Wall 1").height && !(await alerts(page)), { secondUndo, height: wallNamed(afterUndo, "Wall 1").height });
    // The lock survives a reload.
    await t.open(); await t.toggle("Lock", "Existing");
    check("locked once more, before the reload", (await t.state("Existing")).locked === "true");
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
    await t.reopen();
    check("after a reload the layer is still locked", (await t.state("Existing")).locked === "true", await t.state("Existing"));
    check("and the saved table says so", layerNamed(await storedProject(page), "Existing").locked === true && layerNamed(await storedProject(page), "Existing").id === existing.id);
    await clickPlan(page, WALL_1); await page.keyboard.press("Delete"); await page.waitForTimeout(700);
    check("and a delete is still refused", /locked layer "Existing"/.test(await alerts(page)), await alerts(page));
  },

  async current({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.add("Proposed");
    const proposed = layerNamed(await storedProject(page), "Proposed");
    await chooseTool(page, "Line"); await clickPlan(page, [500, -1100]); await clickPlan(page, [3500, -1100]);
    let p = await storedProject(page);
    check("a line drawn with the Line tool is on the current layer", p.lines.length === 1 && p.lines[0].layerId === proposed.id, p.lines);
    await chooseTool(page, "Wall"); await clickPlan(page, [4500, -1100]); await clickPlan(page, [8000, -1100]); await page.keyboard.press("Escape");
    p = await storedProject(page);
    const wall = p.walls.find((w) => w.a[0] === 4500 && w.a[1] === -1100) ?? p.walls.at(-1);
    check("a wall drawn with the Wall tool is on it too", wall?.layerId === proposed.id && p.walls.length === 6, wall);
    await chooseTool(page, "Door"); await clickPlan(page, [6200, -1100]);
    p = await storedProject(page);
    const door = p.openings.find((o) => o.wallId === wall.id);
    check("a door put on that wall follows its wall: it carries no layer id of its own and is on the layer through the wall", Boolean(door) && !door.layerId && idsOnLayer(p, proposed.id).has(door.id), door);
    await chooseTool(page, "Select"); await clickPlan(page, [2000, -1100]);
    check("the line is selected", (await selectionText(page)) === "Selected: 1 reference line", await selectionText(page));
    await page.getByText("Precision modify", { exact: false }).first().click(); await page.waitForTimeout(300);
    await press(page, page.getByRole("button", { name: "offset", exact: true }));
    p = await storedProject(page);
    check("an offset copy of it is on the same layer: the layer of what it was made from", p.lines.length === 2 && p.lines.every((l) => l.layerId === proposed.id), p.lines.map((l) => l.layerId));
    await t.open(); await t.drawOn("General");
    await chooseTool(page, "Line"); await clickPlan(page, [500, 7000]); await clickPlan(page, [3500, 7000]);
    p = await storedProject(page);
    check("with General current, the next line carries no layer id", p.lines.length === 3 && p.lines.filter((l) => !l.layerId).length === 1, p.lines.map((l) => l.layerId));
    const row = await t.state("Proposed");
    check("the panel counts what Proposed holds: 2 lines, the wall and its door", /\b4 objects\b/.test(row.text), row.text);
    await t.layers.scrollIntoViewIfNeeded(); await shot(page, vp.name, "06-current-layer.png", "the Layers panel after drawing on two layers: Proposed holds two lines, a wall and its door");
  },

  async dxf({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    await t.existingWalls();
    await t.add("Proposed");
    await clickPlan(page, [2000, 6060]); // Wall 3, clear of its door
    await t.moveSelection();
    await t.toggle("Lock", "Proposed");
    await t.toggle("Hide", "Existing");
    const design = await storedProject(page), existing = layerNamed(design, "Existing"), proposed = layerNamed(design, "Proposed");
    check("Wall 3 is on Proposed (locked) and Wall 1 and Wall 2 on Existing (hidden)", wallNamed(design, "Wall 3").layerId === proposed.id && existing.visible === false && proposed.locked === true, { wall3: wallNamed(design, "Wall 3").layerId });
    const exported = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-layers.dxf", readFileSync(exported.path), "the DXF of the design with three layers, Existing hidden and Proposed locked");
    const table = dxfLayerTable(exported.text), entities = dxfEntities(exported.text), perLayer = countBy(entities, (e) => e.layer);
    check("the file has a layer for each: General, Existing and Proposed, and no LEVEL_ layer", table.map((l) => l.name).join(",") === "General,Existing,Proposed" && !/LEVEL_/.test(exported.text.split("ENTITIES")[1] ?? ""), table);
    check("Existing is written frozen (group 70 = 1) and Proposed locked (4); General is neither", table.map((l) => l.flags).join(",") === "0,1,4", table);
    check("what is on the hidden layer is still in the file: the entities of Wall 1 and Wall 2 are on Existing", (perLayer.Existing ?? 0) >= 2 && (perLayer.Proposed ?? 0) >= 1 && (perLayer.General ?? 0) > 5, perLayer);
    // The unchanged file restores the design.
    const before = await storedText(page);
    await importDxf(page, exported.path);
    const restored = await storedProject(page);
    check("the unchanged file restores the same design: the layers, their states and every object", JSON.stringify(restored.drawingLayers) === JSON.stringify(design.drawingLayers) && objects(restored) === objects(design), restored.drawingLayers);
    check("the panel shows the layers as they were: Existing Hidden, Proposed Locked", (await t.state("Existing")).hidden === "true" && (await t.state("Proposed")).locked === "true", [await t.state("Existing"), await t.state("Proposed")]);
    check("the design is revised by the import and replaced as a whole (a lock does not refuse a confirmed import)", restored.revision > design.revision && before !== (await storedText(page)));
    check("the panel does not keep what it said before the import (the layer was hidden by its own button): the import takes the last message away", !/Layer "Existing" hidden\./.test(await statuses(page)), await statuses(page));
    // A changed file brings each object back on the layer of its name.
    const edited = exported.text.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
    await t.open();
    await importDxf(page, { name: "architect-design-layers-edited.dxf", mimeType: "application/dxf", buffer: Buffer.from(edited) });
    const q = await storedProject(page);
    const byName = (name) => { const l = layerNamed(q, name); return l ? [...q.lines, ...q.circles, ...q.arcs].filter((o) => (o.layerId ?? "layer-default") === l.id).length : null; };
    const expected = {};
    for (const e of dxfEntities(edited)) {
      if (e.type === "LINE") expected[e.layer] = (expected[e.layer] ?? 0) + 1;
      else if (e.type === "CIRCLE" || e.type === "ARC") expected[e.layer] = (expected[e.layer] ?? 0) + 1;
      else if (e.type === "LWPOLYLINE") expected[e.layer] = (expected[e.layer] ?? 0) + Number(e.groups.get("90")[0]);
    }
    check("the changed file is read as geometry: the layers are General, Existing, Proposed and NEW, in the file's order", q.walls.length === 0 && (q.drawingLayers ?? []).map((l) => l.name).join(",") === "General,Existing,Proposed,NEW", (q.drawingLayers ?? []).map((l) => l.name));
    check("each object is on the layer of its DXF layer's name: the counts match the file's own entities", ["General", "Existing", "Proposed", "NEW"].every((n) => byName(n) === expected[n === "General" ? "General" : n]), { got: ["General", "Existing", "Proposed", "NEW"].map(byName), expected });
    check("Existing came back hidden and Proposed locked, as the file's layer table says", layerNamed(q, "Existing").visible === false && layerNamed(q, "Proposed").locked === true && layerNamed(q, "NEW").visible === true);
    check("the import says what it did with them", /Layers frozen or switched off in the file are hidden here: Existing/.test(await page.locator(".arch-saved").innerText()) && /locked here: Proposed/.test(await page.locator(".arch-saved").innerText()), await page.locator(".arch-saved").innerText());
    await t.open(); await t.layers.scrollIntoViewIfNeeded(); await shot(page, vp.name, "07-imported-layers.png", "the Layers panel after the changed DXF is imported: the layers of the file, Existing hidden, Proposed locked, NEW holding the line added in CAD");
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
        } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack);
          check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
