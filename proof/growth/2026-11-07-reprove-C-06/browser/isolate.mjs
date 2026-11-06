// C-06 Isolate and Show all layers, browser journey. Two scenarios, each in its own browser context from a freshly loaded demonstration design. In both, Wall 1 and Wall 2 are put on a layer Existing
// (with the window on Wall 1 and the two dimensions their walls host: 5 objects), the two room tags on a layer Rooms, and Rooms is locked.
//   isolate   Isolate is pressed on Existing: only Existing is shown, only its objects are drawn and picked (a click anywhere else picks nothing, a window drag round the whole plan takes only its two
//             walls), every saved object record and every layer id is byte for byte what it was, and Rooms is still locked
//   showall   Show all layers is pressed after that: every layer is shown again, every mark is drawn and picked again, every object record and layer id is still what it was and Rooms is still locked;
//             the pressed Isolate button on its own does the same
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events; typing is real keyboard input.
//
//   node isolate.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node isolate.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against a deliberate break of the one rule it proves (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, clickPlan, dragPlan, drawnIds, openPanel, plan, press, selectionText, statuses, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["isolate", "showall"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "isolate.red.json" : "isolate.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "drawingLayers.ts", A + "LayerPanel.tsx", A + "drawing.ts", A + "selection.ts", A + "model.ts", A + "ArchitectWorkspace.tsx"];

/** The one rule each scenario proves, broken on purpose for the red run: the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  isolate: { file: A + "drawingLayers.ts", from: "table.map((l) => ({ ...l, visible: l.id === id }))", to: "table.map((l) => ({ ...l, visible: l.id === id || l.id === DEFAULT_LAYER_ID }))", what: "Isolate leaves the default layer General shown" },
  showall: { file: A + "drawingLayers.ts", from: "table.map((l) => ({ ...l, visible: true }))", to: "table.map((l) => ({ ...l, visible: true, locked: false }))", what: "Show all layers also unlocks every layer" },
};

const evidence = makeEvidence({ schema: "xray.c06-isolate-show-all.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });

// ---- the design -------------------------------------------------------------------------------------------------------------------------------
const objectKeys = ["walls", "openings", "slabs", "roofs", "lines", "circles", "arcs", "grids", "roomTags", "dimensions", "freeDimensions"];
/** Every stored object, as text: two designs hold the same objects (every record, its layer id included) when this is the same. */
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const objects = (p) => canon(objectKeys.map((k) => p[k] ?? []));
const layerNamed = (p, name) => (p.drawingLayers ?? []).find((l) => l.name === name);
const allIds = (p) => new Set(objectKeys.flatMap((k) => (p[k] ?? []).map((o) => o.id)));
/** The id of every object that is on a layer: its own, and a door, window or dimension that follows its wall. */
function idsOnLayer(p, layerId) {
  const own = new Set();
  for (const k of ["walls", "slabs", "roofs", "lines", "circles", "arcs", "grids", "roomTags", "freeDimensions"]) for (const o of p[k] ?? []) if (o.layerId === layerId) own.add(o.id);
  for (const k of ["openings", "dimensions"]) for (const o of p[k]) if (o.layerId === layerId || (!o.layerId && own.has(o.wallId))) own.add(o.id);
  return own;
}
const WALL_1 = [7000, 60], WALL_2 = [9060, 4500], BOTTOM_WALL = [3000, 6060], STUDIO = [3000, 3000];
const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** Everything one scenario needs from the page. */
function tools(page) {
  const t = {
    layers: null,
    row: (name) => t.layers.locator(`li[data-layer-name="${name}"]`),
    async open() { t.layers = await openPanel(page, "layer-panel"); return t.layers; },
    async add(name) { await typeInto(page, t.layers.getByLabel("New layer name"), name); await press(page, t.layers.getByRole("button", { name: "Add layer", exact: true })); },
    async toggle(verb, name) { await press(page, t.layers.getByRole("button", { name: `${verb} layer ${name}`, exact: true })); },
    async moveSelection() { await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true })); await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true })); },
    async drawOn(name) { await t.row(name).getByLabel(`Draw on layer ${name}`).check(); await page.waitForTimeout(300); },
    pressed: (verb, name) => t.layers.getByRole("button", { name: `${verb} layer ${name}`, exact: true }).getAttribute("aria-pressed"),
    state: async (name) => { const r = t.row(name); return { hidden: await r.getAttribute("data-hidden"), locked: await r.getAttribute("data-locked"), text: (await r.innerText()).replace(/\s+/g, " ").trim() }; },
    async scrollToPlan() { await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    /** The design both scenarios start from: Existing holds Wall 1, Wall 2, W01 and their two dimensions; Rooms holds the two room tags and is locked; General is drawn on. */
    async layersAsDescribed(check) {
      await openDesignWorkspace(page); await t.open();
      await t.add("Existing");
      await clickPlan(page, WALL_1); await clickPlan(page, WALL_2, { shift: true });
      await t.moveSelection();
      await t.add("Rooms");
      await page.getByText("Select all of a kind", { exact: true }).first().click(); await page.waitForTimeout(400);
      await press(page, page.getByRole("button", { name: /^Select all room tags \(2\)/ }));
      await t.moveSelection();
      await t.toggle("Lock", "Rooms");
      await t.drawOn("General");
      const p = await storedProject(page), existing = layerNamed(p, "Existing"), rooms = layerNamed(p, "Rooms");
      const onExisting = idsOnLayer(p, existing.id), onRooms = idsOnLayer(p, rooms.id);
      check("set up: Existing holds Wall 1, Wall 2, the window W01 and their two dimensions (5 objects), Rooms holds the two room tags (2 objects) and is locked, nothing is hidden",
        onExisting.size === 5 && onRooms.size === 2 && rooms.locked === true && !existing.locked && p.drawingLayers.every((l) => l.visible), { existing: onExisting.size, rooms: onRooms.size, layers: p.drawingLayers.map((l) => `${l.name} ${l.visible ? "shown" : "hidden"}${l.locked ? " locked" : ""}`) });
      return { before: p, existing, rooms, onExisting, onRooms, drawnBefore: await drawnIds(page) };
    },
  };
  return t;
}

/** What the layer table says: names with their shown and locked flags, in order. */
const tableText = (p) => p.drawingLayers.map((l) => `${l.name}:${l.visible ? "shown" : "hidden"}:${l.locked ? "locked" : "unlocked"}`).join(", ");
const ids = (p) => p.drawingLayers.map((l) => l.id).join(",");
const names = (p) => p.drawingLayers.map((l) => l.name).join(",");

// ---- the scenarios --------------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async isolate({ page, vp, check }) {
    const t = tools(page);
    const { before, existing, onExisting, drawnBefore } = await t.layersAsDescribed(check);
    check("before, the plan draws every object that is on Existing", [...onExisting].every((id) => drawnBefore.includes(id)), drawnBefore.length);
    await t.toggle("Isolate", "Existing");
    const isolated = await storedProject(page);
    check("Isolate on Existing: it is the only layer shown (General and Rooms are hidden)", same(isolated.drawingLayers.filter((l) => l.visible).map((l) => l.name), ["Existing"]), tableText(isolated));
    check("Isolate changed the layer table and no object: every saved object record, its layer id included, is byte for byte what it was", objects(isolated) === objects(before) && isolated.revision === before.revision + 1);
    check("no layer was added, removed, renamed or re-numbered: the layer ids and names are as they were", ids(isolated) === ids(before) && names(isolated) === names(before), { before: ids(before), after: ids(isolated) });
    check("the lock is as it was: Rooms is still locked and Existing and General are not", isolated.drawingLayers.map((l) => l.locked).join() === before.drawingLayers.map((l) => l.locked).join() && layerNamed(isolated, "Rooms").locked === true, tableText(isolated));
    const row = await t.state("Existing");
    check("the panel shows Isolate pressed on Existing and Hidden on the other two layers", (await t.pressed("Isolate", "Existing")) === "true" && (await t.state("General")).hidden === "true" && (await t.state("Rooms")).hidden === "true" && row.hidden === "false", { existing: row, general: await t.state("General"), rooms: await t.state("Rooms") });
    const drawn = await drawnIds(page), saved = allIds(isolated);
    check("the plan draws every object that is on Existing", [...onExisting].every((id) => drawn.includes(id)), [...onExisting].filter((id) => !drawn.includes(id)));
    check("and no other saved object: nothing of General or Rooms is drawn", drawn.filter((id) => saved.has(id) && !onExisting.has(id)).length === 0, drawn.filter((id) => saved.has(id) && !onExisting.has(id)));
    await t.scrollToPlan(); await shot(page, vp.name, "01-isolated-plan.png", "the plan with only the layer Existing shown: Wall 1, Wall 2, the window and their dimensions");
    await clickPlan(page, WALL_1);
    check("a click on Wall 1 picks it", /\b1 wall\b/.test(await selectionText(page)), await selectionText(page));
    await clickPlan(page, BOTTOM_WALL);
    check("a click on the bottom wall, which is on General, picks nothing", (await selectionText(page)) === "", await selectionText(page));
    await clickPlan(page, STUDIO);
    check("and neither does a click in the studio, where the slab, a room tag and the floor are", (await selectionText(page)) === "", await selectionText(page));
    await dragPlan(page, [-1200, -1200], [10500, 7200]);
    const boxed = await selectionText(page);
    check("a window drag round the whole plan takes the 2 walls of Existing and nothing of General or Rooms", /\b2 walls\b/.test(boxed) && !/slab|roof|room|circle|line|grid/.test(boxed), boxed);
    await t.open(); await t.layers.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-isolated-panel.png", "the Layers panel with Isolate pressed on Existing, General and Rooms hidden and Rooms still locked");
  },

  async showall({ page, vp, check }) {
    const t = tools(page);
    const { before, onExisting, drawnBefore } = await t.layersAsDescribed(check);
    await t.toggle("Isolate", "Existing");
    const isolated = await storedProject(page);
    check("Existing is isolated first", same(isolated.drawingLayers.filter((l) => l.visible).map((l) => l.name), ["Existing"]), tableText(isolated));
    const hiddenNow = await drawnIds(page);
    check("and the plan draws fewer marks than before", hiddenNow.length < drawnBefore.length, { isolated: hiddenNow.length, before: drawnBefore.length });
    await press(page, t.layers.getByRole("button", { name: "Show all layers", exact: true }));
    const shown = await storedProject(page);
    check("Show all layers: every layer is shown", shown.drawingLayers.every((l) => l.visible), tableText(shown));
    check("with the locks as they were: Rooms is still locked and Existing and General are not", shown.drawingLayers.map((l) => l.locked).join() === before.drawingLayers.map((l) => l.locked).join() && layerNamed(shown, "Rooms").locked === true, tableText(shown));
    check("every saved object record, its layer id included, is byte for byte what it was before the isolate", objects(shown) === objects(before) && shown.revision === isolated.revision + 1);
    check("and the layers are the same layers: ids and names as they were", ids(shown) === ids(before) && names(shown) === names(before), { before: ids(before), after: ids(shown) });
    const drawn = await drawnIds(page);
    check("the plan draws every mark it drew before the isolate", same(drawn, drawnBefore), { before: drawnBefore.length, now: drawn.length, missing: drawnBefore.filter((id) => !drawn.includes(id)).slice(0, 6) });
    check("the panel shows no layer Hidden, Rooms Locked, and Show all layers is now disabled", (await t.state("General")).hidden === "false" && (await t.state("Existing")).hidden === "false" && (await t.state("Rooms")).hidden === "false" && /Locked/.test((await t.state("Rooms")).text) && (await t.layers.getByRole("button", { name: "Show all layers", exact: true }).isDisabled()), { rooms: await t.state("Rooms") });
    await t.scrollToPlan(); await shot(page, vp.name, "03-shown-again-plan.png", "the plan after Show all layers: every mark is back");
    await clickPlan(page, BOTTOM_WALL);
    check("a click on the bottom wall picks a wall again", /\b1 wall\b/.test(await selectionText(page)), await selectionText(page));
    await dragPlan(page, [-1200, -1200], [10500, 7200]);
    check("and a window drag round the plan takes all 5 walls", /\b5 walls\b/.test(await selectionText(page)), await selectionText(page));
    await t.open(); await t.layers.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "04-shown-again-panel.png", "the Layers panel after Show all layers: no layer Hidden, Rooms still Locked");
    // The pressed Isolate button on its own does the same as Show all.
    await t.toggle("Isolate", "Existing");
    check("Isolate on Existing again isolates it", same((await storedProject(page)).drawingLayers.filter((l) => l.visible).map((l) => l.name), ["Existing"]) && (await t.pressed("Isolate", "Existing")) === "true");
    await t.toggle("Isolate", "Existing");
    const toggled = await storedProject(page);
    check("pressing the pressed Isolate button shows every layer again, with Rooms still locked and every object as it was", toggled.drawingLayers.every((l) => l.visible) && layerNamed(toggled, "Rooms").locked === true && objects(toggled) === objects(before), tableText(toggled));
    check("and says so", /Every layer is shown\./.test(await statuses(page)), await statuses(page));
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
          await SCENARIOS[name]({ page, vp, check });
        } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack);
          check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + JSON.stringify(f.detail).slice(0, 300) : ""}`);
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
