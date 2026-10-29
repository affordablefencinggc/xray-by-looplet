// Naming of new objects, browser journey: a roof, a slab, a door, a window and a grid line drawn after something of the same kind was deleted takes the first unused name; it never repeats one.
// Four scenarios, each in its own browser context from a freshly loaded demonstration design (its roof is "Main roof", its slab "Ground slab", its marks D01 W01 D02, its grid lines A B 1 2):
//   roofs   two roofs are drawn with the Roof tool (Roof 2, Roof 3), Roof 2 is deleted from the Design objects list, a third is drawn and is called Roof 4, not a second Roof 3
//   slabs   the same with the Slab tool (Slab 2, Slab 3, delete Slab 2, then Slab 4)
//   marks   D01 is deleted, a door is placed with the Door tool and is D03 (the count says D02, which D02 holds), then a window with the Window tool is W02
//   grids   grid lines A and 1 are deleted; the next vertical line is C (not a second B) and the next horizontal one is 3 (not a second 2)
// What a person sees is checked: the name field of the inspector, the Design objects list (no two entries read the same) and the saved design (every name is unique and the design validates).
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events.
//
//   node new-element-names.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node new-element-names.mjs [http://127.0.0.1:8127/] --expect-red  against the previous ArchitectWorkspace.tsx (it counts instead of looking for a free name): every scenario must fail a check
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["roofs", "slabs", "marks", "grids"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "new-element-names.red.json" : "new-element-names.json");
const runsDir = red ? "runs-red" : "runs";
const SOURCE_PATHS = ["src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/entityNames.ts"];
const model = await import(pathToFileURL(join(repoRoot, "src/studio/architect/model.ts")).href);

// ---- the page --------------------------------------------------------------------------------------------------------------------------------
const storedProject = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
const unique = (list) => new Set(list).size === list.length;

function tools(page) {
  const plan = page.locator("svg.architect-plan");
  const t = {
    plan,
    screen: (mm) => plan.evaluate((svg, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, mm),
    async showPlan() { await plan.evaluate((svg) => svg.scrollIntoView({ block: "center" })); await page.waitForTimeout(400); },
    /** A real click at a design point. */
    async click(at) {
      await t.showPlan();
      const p = await t.screen(at);
      await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up();
      await page.waitForTimeout(450);
    },
    async tool(name) { const b = page.getByRole("button", { name, exact: true }).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(300); },
    async start() {
      await openDesignWorkspace(page);
      await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
      await plan.waitFor();
    },
    async pickFromList(id) {
      const summary = page.locator(".arch-design-tree > summary");
      if ((await page.locator("details.arch-design-tree").getAttribute("open")) === null) { await summary.scrollIntoViewIfNeeded(); await summary.click(); await page.waitForTimeout(300); }
      const row = page.locator(`.arch-design-tree button[data-id="${id}"]`);
      await row.scrollIntoViewIfNeeded(); await row.click(); await page.waitForTimeout(450);
    },
    /** What the Design objects list prints, one entry per object. */
    listed: () => page.locator(".arch-design-tree button[data-id]").allInnerTexts().then((texts) => texts.map((x) => x.replace(/\s+/g, " ").trim())),
    dialog: page.getByRole("dialog"),
    /** The delete button of the inspector, whatever it says ("Delete selected door", "Delete selected element"); a confirmation, if one is asked, is confirmed. */
    async deleteSelected() {
      const button = page.locator("button.arch-delete");
      await button.scrollIntoViewIfNeeded(); await button.click(); await page.waitForTimeout(500);
      if (await t.dialog.count()) { await t.dialog.getByRole("button", { name: "Confirm design change", exact: true }).click(); await page.waitForTimeout(700); }
    },
    /** A rectangle drawn with the Roof or Slab tool: four corners and a click back on the first one closes it. */
    async drawBoundary(tool, [x0, y0, x1, y1]) {
      await t.tool(tool);
      for (const corner of [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]) await t.click(corner);
    },
    field: (label) => page.getByLabel(label, { exact: true }).inputValue(),
  };
  return t;
}

const evidence = makeEvidence({ schema: "xray.new-element-names/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);

/** The design as saved is a valid design, and the names of one kind of object are all different. */
function validNames(project, key, pick) {
  try { model.validateProject(structuredClone(project)); } catch { return false; }
  return unique(project[key].map(pick));
}

// ---- the scenarios ---------------------------------------------------------------------------------------------------------------------------
async function boundaries({ page, t, ok, vp }, tool, key, word, field, file, plural) {
  await t.start();
  const start = await storedProject(page);
  ok(`the demonstration design has one ${tool} and the names of the new ones will count from it`, start[key].length === 1, JSON.stringify(start[key].map((x) => x.name)));
  await t.drawBoundary(word, [1000, 1000, 2800, 2200]);
  const second = (await storedProject(page))[key].at(-1);
  ok(`the first ${tool} drawn is called ${word} 2`, second?.name === `${word} 2`, second?.name);
  ok(`and the inspector shows it: ${field} ${word} 2`, (await t.field(field)) === `${word} 2`);
  await t.drawBoundary(word, [3200, 1000, 5000, 2200]);
  const third = (await storedProject(page))[key].at(-1);
  ok(`the second ${tool} drawn is called ${word} 3`, third?.name === `${word} 3`, third?.name);
  await t.tool("Select");
  await t.pickFromList(second.id);
  ok(`${word} 2 is the selection`, (await t.field(field)) === `${word} 2`);
  await t.deleteSelected();
  const afterDelete = await storedProject(page);
  ok(`${word} 2 was deleted and ${plural} left are ${key === "roofs" ? "Main roof" : "Ground slab"} and ${word} 3`, JSON.stringify(afterDelete[key].map((x) => x.name)) === JSON.stringify([key === "roofs" ? "Main roof" : "Ground slab", `${word} 3`]), JSON.stringify(afterDelete[key].map((x) => x.name)));
  await t.drawBoundary(word, [3200, 3000, 5000, 4200]);
  const saved = await storedProject(page), fourth = saved[key].at(-1);
  ok(`the ${tool} drawn after the deletion is called ${word} 4, not a second ${word} 3`, fourth?.name === `${word} 4`, JSON.stringify(saved[key].map((x) => x.name)));
  ok(`and the inspector shows ${word} 4`, (await t.field(field)) === `${word} 4`);
  await t.pickFromList(fourth.id);
  const listed = await t.listed();
  ok("no two entries of the Design objects list read the same", unique(listed), listed.join(" | "));
  ok(`the saved design validates and every ${tool} name in it is different`, validNames(saved, key, (x) => x.name), JSON.stringify(saved[key].map((x) => x.name)));
  await t.showPlan();
  await shot(page, vp.name, file, `the Design objects list with ${word} 4 selected: the ${plural} are listed as ${key === "roofs" ? "Main roof" : "Ground slab"}, ${word} 3 and ${word} 4, each once (the status line says Selected: 1 ${tool})`);
}

const SCENARIOS = {
  roofs: (ctx) => boundaries(ctx, "roof", "roofs", "Roof", "Roof name", "01-roofs-named.png", "roofs"),
  slabs: (ctx) => boundaries(ctx, "slab", "slabs", "Slab", "Slab name", "02-slabs-named.png", "slabs"),

  async marks({ page, t, ok, vp }) {
    await t.start();
    const start = await storedProject(page), d01 = start.openings.find((o) => o.tag === "D01");
    ok("the demonstration design has the marks D01, W01 and D02", JSON.stringify(start.openings.map((o) => o.tag)) === JSON.stringify(["D01", "W01", "D02"]), JSON.stringify(start.openings.map((o) => o.tag)));
    await t.tool("Select");
    await t.pickFromList(d01.id);
    ok("D01 is the selection", (await t.field("Opening tag")) === "D01");
    await t.deleteSelected();
    const afterDelete = await storedProject(page);
    ok("D01 was deleted: W01 and D02 are left", JSON.stringify(afterDelete.openings.map((o) => o.tag)) === JSON.stringify(["W01", "D02"]), JSON.stringify(afterDelete.openings.map((o) => o.tag)));
    await t.tool("Door");
    await t.click([9000, 3000]);
    const withDoor = await storedProject(page), door = withDoor.openings.at(-1);
    ok("the door placed on the east wall is D03: the next free mark, not a mark chosen at random", door?.kind === "door" && door?.tag === "D03", JSON.stringify(withDoor.openings.map((o) => o.tag)));
    ok("and the inspector shows Opening tag D03", (await t.field("Opening tag")) === "D03");
    await t.tool("Window");
    await t.click([9000, 5000]);
    const withWindow = await storedProject(page), win = withWindow.openings.at(-1);
    ok("the window placed after it is W02", win?.kind === "window" && win?.tag === "W02", JSON.stringify(withWindow.openings.map((o) => o.tag)));
    ok("the saved design validates and no two marks are the same, whatever their case", model.validateProject(structuredClone(withWindow)) && unique(withWindow.openings.map((o) => o.tag.toLowerCase())), JSON.stringify(withWindow.openings.map((o) => o.tag)));
    await t.tool("Select");
    await t.pickFromList(door.id);
    const listed = await t.listed();
    ok("the Design objects list shows each mark once: W01, D02, D03 and W02", ["W01", "D02", "D03", "W02"].every((tag) => listed.filter((x) => x === tag).length === 1), listed.join(" | "));
    ok("the plan prints D03 and W02 beside their openings", (await t.plan.locator("text", { hasText: "D03" }).count()) >= 1 && (await t.plan.locator("text", { hasText: "W02" }).count()) >= 1);
    await t.showPlan();
    await shot(page, vp.name, "03-marks-named.png", "the plan with D03 and W02 on the east wall beside the existing W01 and D02, and the Design objects list with each mark once; D03 is the selection and the inspector's Opening tag field reads D03");
  },

  async grids({ page, t, ok, vp }) {
    await t.start();
    const start = await storedProject(page), idOf = (project, label) => project.grids.find((g) => g.label === label)?.id;
    ok("the demonstration design has grid lines A and B (vertical) and 1 and 2 (horizontal)", JSON.stringify(start.grids.map((g) => g.label)) === JSON.stringify(["A", "B", "1", "2"]), JSON.stringify(start.grids.map((g) => g.label)));
    await t.tool("Select");
    await t.pickFromList(idOf(start, "A"));
    ok("grid line A is the selection", (await t.field("Grid label")) === "A");
    await t.deleteSelected();
    await t.pickFromList(idOf(await storedProject(page), "1"));
    ok("grid line 1 is the selection", (await t.field("Grid label")) === "1");
    await t.deleteSelected();
    const afterDelete = await storedProject(page);
    ok("A and 1 were deleted: B and 2 are left", JSON.stringify(afterDelete.grids.map((g) => g.label)) === JSON.stringify(["B", "2"]), JSON.stringify(afterDelete.grids.map((g) => g.label)));
    await t.tool("Grid");
    await t.click([3000, 3000]);
    const withX = await storedProject(page), x = withX.grids.at(-1);
    ok("the next vertical grid line is C, not a second B", x?.axis === "x" && x?.label === "C" && x?.position === 3000, JSON.stringify(withX.grids.map((g) => [g.label, g.axis])));
    ok("and the inspector shows Grid label C", (await t.field("Grid label")) === "C");
    if (!(await page.getByLabel("Grid axis", { exact: true }).count())) await t.tool("Grid"); // the tool stays on after a line is placed
    await page.getByLabel("Grid axis", { exact: true }).selectOption("y"); await page.waitForTimeout(300);
    await t.click([4000, 4500]);
    const withY = await storedProject(page), y = withY.grids.at(-1);
    ok("the next horizontal grid line is 3, not a second 2", y?.axis === "y" && y?.label === "3" && y?.position === 4500, JSON.stringify(withY.grids.map((g) => [g.label, g.axis])));
    ok("the saved design validates and no two grid lines carry the same label", validNames(withY, "grids", (g) => g.label), JSON.stringify(withY.grids.map((g) => g.label)));
    await t.tool("Select");
    await t.pickFromList(x.id);
    const listed = await t.listed();
    ok("the Design objects list shows each grid line once: Grid B, Grid 2, Grid C and Grid 3", ["Grid B", "Grid 2", "Grid C", "Grid 3"].every((name) => listed.filter((l) => l === name).length === 1), listed.join(" | "));
    await t.showPlan();
    await shot(page, vp.name, "04-grids-named.png", "the plan with grid lines B and 2 from the design and the new C and 3 in the margins, each label once, and the Design objects list with Grid B, Grid 2, Grid C and Grid 3; the inspector's Grid label reads C");
  },
};

// ---- running ----------------------------------------------------------------------------------------------------------------------------------
async function runScenario(vp, name) {
  const errors = [], checks = [];
  // A browser of its own for each scenario: the design view draws a live 3D model, and one browser that has run several of them can lose a tab.
  const browser = await chromium.launch({ headless: true });
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (what, condition, detail = "") => { checks.push({ name: what, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, what + (detail ? ": " + clean(detail) : "")); };
  const t = tools(page);
  try {
    await SCENARIOS[name]({ page, t, ok, vp });
    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${name}: ${checks.length} checks passed`);
    return null;
  } catch (error) {
    if (/Target crashed/.test(String(error?.message ?? error))) throw error; // the machine, not a check: the caller starts the scenario again
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await t.showPlan().catch(() => {});
    await shot(page, vp.name, red ? `red-state-${name}.png` : `failure-${name}.png`, "the page at the check that failed").catch(() => {});
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) });
    if (red) { console.log(`[${vp.name}] ${name}: RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

let failure = null;
try {
  const reds = [];
  for (const vp of runViewports) for (const name of scenarios) {
    let failedAt;
    for (let attempt = 1; ; attempt++) {
      try { failedAt = await runScenario(vp, name); break; }
      catch (error) {
        // The one thing a rerun is allowed for is the browser losing its tab (Playwright says Target crashed): that is the machine, not the app, and the scenario starts again from a fresh design in a fresh browser.
        if (attempt === 1 && /Target crashed/.test(String(error?.message ?? error))) { evidence.tabCrashes = [...(evidence.tabCrashes ?? []), { viewport: vp.name, scenario: name }]; console.log(`[${vp.name}] ${name}: the browser lost its tab, starting the scenario again`); continue; }
        throw error;
      }
    }
    reds.push({ vp: vp.name, name, failedAt });
  }
  if (red) {
    const green = reds.filter((r) => !r.failedAt);
    assert.ok(!green.length, "the red run must fail a check in every scenario at every viewport; it did not in: " + green.map((r) => `${r.vp} ${r.name}`).join(", "));
    evidence.redFailures = reds;
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  finish(evidence, resultPath, failure);
  console.log((red ? "NEW ELEMENT NAMES RED RUN " : "NEW ELEMENT NAMES GREEN RUN ") + evidence.result);
}
