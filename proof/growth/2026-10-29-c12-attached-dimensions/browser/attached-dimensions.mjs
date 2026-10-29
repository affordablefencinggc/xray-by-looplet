// C-12 part 1 browser journey: a free dimension picked on the end of a wall, a line or a circle follows it.
// Five scenarios, each in its own browser context from a freshly loaded demonstration design:
//   follow   the Free dimension tool is clicked on the two ends of wall 1: the dimension keeps a reference to each end, the inspector says what each end follows, the plan reads 9000; the wall's End X is
//            typed as 9500 and the dimension reads 9500, its Start Y as 500 and it reads 9513; the saved design validates and keeps following; one Undo gives 9500 back
//   delete   deleting wall 1 asks first and says it takes the window it hosts and two dimensions (the one it hosts and the one that follows it); Confirm removes them; one Undo brings all of it back with the
//            reference intact; a reference line with a dimension on its ends asks the same and takes the dimension
//   stop     "Stop following the drawing" keeps the dimension's points and drops the references; the next edit of the wall leaves it at 9000; one Undo gives the references back
//   fixed    a dimension placed on empty paper has fixed points, says so, and does not move when the wall next to it does
//   moved    the Move panel of C-08 moves wall 1 down 500 mm: the preview lists the wall and the dimension that follows it, Apply moves both, the dimension still reads 9000, one Undo gives both back
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks and drags are real pointer events; typing is real keyboard input.
//
//   node attached-dimensions.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node attached-dimensions.mjs [http://127.0.0.1:8127/] --expect-red  against the previous model.ts, ArchitectWorkspace.tsx, ArchitectInspector.tsx, batchEdit.ts and editingFeedback.ts: every scenario must fail a check
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["follow", "delete", "stop", "fixed", "moved"];
const ELL = String.fromCharCode(0x2026); // the ellipsis on the buttons of the Move, rotate, scale or copy section that ask for a preview
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "attached-dimensions.red.json" : "attached-dimensions.json");
const runsDir = red ? "runs-red" : "runs";
const SOURCE_PATHS = ["src/studio/architect/model.ts", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/ArchitectInspector.tsx", "src/studio/architect/batchEdit.ts", "src/studio/architect/editingFeedback.ts", "src/studio/architect/dimensionAnchors.ts", "src/studio/architect/transforms.ts", "src/studio/architect/TransformPanel.tsx"];
const model = await import(pathToFileURL(join(repoRoot, "src/studio/architect/model.ts")).href);

// ---- the page --------------------------------------------------------------------------------------------------------------------------------
const storedProject = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
/** The design with every revision number taken out, as text: two states are the same design when this is the same. */
const withoutRevisions = (project) => JSON.stringify(project, (key, value) => (key === "revision" ? undefined : value));
const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
const nearPoint = (p, q, tolerance = 1e-6) => Array.isArray(p) && near(p[0], q[0], tolerance) && near(p[1], q[1], tolerance);
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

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
    /** The ids the Design objects list shows as selected. */
    selectedIds: () => page.locator('.arch-design-tree button[aria-pressed="true"]').evaluateAll((buttons) => buttons.map((b) => b.getAttribute("data-id"))),
    async start() {
      await openDesignWorkspace(page);
      await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
      await plan.waitFor();
    },
    async ids() {
      const project = await storedProject(page), map = {};
      for (const w of project.walls) map[w.name] = w.id;
      for (const o of project.openings) map[o.tag] = o.id;
      return map;
    },
    /** What the plan prints for one object's text, e.g. a dimension's reading. */
    reading: (id) => plan.locator(`text[data-entity-id="${id}"]`).first().textContent().catch(() => null),
    async fill(label, value) {
      const box = page.getByLabel(label, { exact: true });
      await box.scrollIntoViewIfNeeded(); await box.click();
      await page.keyboard.press("Control+A"); await page.keyboard.type(String(value));
      await page.keyboard.press("Enter"); await page.waitForTimeout(600);
    },
    async pickFromList(id) {
      const summary = page.locator(".arch-design-tree > summary");
      if ((await page.locator("details.arch-design-tree").getAttribute("open")) === null) { await summary.scrollIntoViewIfNeeded(); await summary.click(); await page.waitForTimeout(300); }
      const row = page.locator(`.arch-design-tree button[data-id="${id}"]`);
      await row.scrollIntoViewIfNeeded(); await row.click(); await page.waitForTimeout(450);
    },
    note: () => page.getByTestId("dimension-follows").innerText().catch(() => ""),
    stopButton: page.getByRole("button", { name: "Stop following the drawing", exact: true }),
    undoButton: page.getByRole("button", { name: /^Undo:/ }),
    async undo() { await t.undoButton.scrollIntoViewIfNeeded(); await t.undoButton.click(); await page.waitForTimeout(700); },
    /** Place a free dimension with two real clicks and return its record. */
    async placeFree(a, b) {
      await t.tool("Free dimension");
      await t.click(a); await t.click(b);
      const project = await storedProject(page);
      return project.freeDimensions?.at(-1) ?? null;
    },
    dialog: page.getByRole("dialog"),
  };
  return t;
}

const evidence = makeEvidence({ schema: "xray.c12.attached-dimensions/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);

// ---- the scenarios ---------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async follow({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    const dim = await t.placeFree([0, 0], [9000, 0]);
    ok("two clicks with the Free dimension tool on the two ends of wall 1 make one free dimension", dim && nearPoint(dim.a, [0, 0]) && nearPoint(dim.b, [9000, 0]), JSON.stringify(dim));
    ok("it keeps a reference to each end: the start of wall 1 and the end of wall 1", dim.aRef?.id === id["Wall 1"] && dim.aRef?.end === "a" && dim.bRef?.id === id["Wall 1"] && dim.bRef?.end === "b", JSON.stringify([dim.aRef, dim.bRef]));
    const noteText = await t.note();
    ok("the inspector says what each end follows", /Point A follows the start of Wall 1; point B follows the end of Wall 1\./.test(noteText), noteText);
    ok("and offers to stop it", (await t.stopButton.count()) === 1);
    ok("the plan reads 9000 on the dimension", (await t.reading(dim.id)) === "9000", String(await t.reading(dim.id)));
    await t.showPlan();
    await shot(page, vp.name, "01-attached-dimension.png", "the plan with the new free dimension under wall 1 reading 9000, and the inspector: Free dimension 9000 mm, 'Point A follows the start of Wall 1; point B follows the end of Wall 1. The reading changes when that geometry changes.' and the Stop following the drawing button");
    // Edit the wall: End X 9000 to 9500.
    await t.tool("Select");
    await t.pickFromList(id["Wall 1"]);
    const before = await storedProject(page);
    await t.fill("End X mm", 9500);
    const after = await storedProject(page), freeAfter = after.freeDimensions.find((d) => d.id === dim.id);
    ok("typing End X 9500 for wall 1 moved the wall's end and the dimension's point with it", nearPoint(after.walls.find((w) => w.id === id["Wall 1"]).b, [9500, 0]) && nearPoint(freeAfter.b, [9500, 0]) && nearPoint(freeAfter.a, [0, 0]), JSON.stringify([freeAfter.a, freeAfter.b]));
    ok("the plan reads 9500 on the free dimension", (await t.reading(dim.id)) === "9500", String(await t.reading(dim.id)));
    await t.fill("Start Y mm", 500);
    const tilted = await storedProject(page), freeTilted = tilted.freeDimensions.find((d) => d.id === dim.id);
    ok("typing Start Y 500 tilts the wall and the dimension follows: its start is 0,500 and it reads 9513, the length along the wall", nearPoint(freeTilted.a, [0, 500]) && (await t.reading(dim.id)) === "9513", `${JSON.stringify(freeTilted.a)} ${await t.reading(dim.id)}`);
    await t.showPlan();
    await shot(page, vp.name, "02-dimension-follows-the-wall.png", "the plan after wall 1 was edited (End X 9500, Start Y 500): the wall is tilted and the free dimension runs along it reading 9513");
    ok("the saved design validates the way a reload validates it and still follows: the same points, the same references", (() => { const v = model.validateProject(structuredClone(tilted)); const d = v.freeDimensions.find((x) => x.id === dim.id); return d.aRef?.end === "a" && d.bRef?.end === "b" && nearPoint(d.a, freeTilted.a) && nearPoint(d.b, freeTilted.b); })());
    await t.undo(); await t.undo();
    const undone = await storedProject(page);
    ok("two Undos give back the design as it was after the dimension was placed, reading 9000", withoutRevisions({ ...undone, revision: 0 }) === withoutRevisions({ ...before, revision: 0 }) && (await t.reading(dim.id)) === "9000", String(await t.reading(dim.id)));
  },

  async delete({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    const dim = await t.placeFree([0, 0], [9000, 0]);
    ok("a dimension is placed on the ends of wall 1", dim?.aRef?.id === id["Wall 1"], JSON.stringify(dim));
    await t.tool("Select");
    await t.pickFromList(id["Wall 1"]);
    const before = await storedProject(page);
    await page.getByRole("button", { name: "Delete selected wall", exact: true }).click(); await page.waitForTimeout(500);
    const text = await t.dialog.innerText();
    ok("deleting wall 1 asks first and says it also removes the window it hosts and two dimensions", /Delete Wall 1\?/.test(text) && /1 hosted window/.test(text) && /2 dimensions/.test(text), text);
    await shot(page, vp.name, "03-delete-wall-asks.png", "the Review design change dialog: Delete Wall 1? This also removes 1 hosted window and 2 dimensions. Undo remains available. Continue? with Cancel change and Confirm design change");
    await t.dialog.getByRole("button", { name: "Cancel change", exact: true }).click(); await page.waitForTimeout(400);
    ok("Cancel changes nothing", withoutRevisions(await storedProject(page)) === withoutRevisions(before) && (await storedProject(page)).revision === before.revision);
    await page.getByRole("button", { name: "Delete selected wall", exact: true }).click(); await page.waitForTimeout(500);
    await t.dialog.getByRole("button", { name: "Confirm design change", exact: true }).click(); await page.waitForTimeout(800);
    const gone = await storedProject(page);
    ok("Confirm removed the wall, its window, the dimension it hosts and the dimension that followed it, and nothing else", gone.walls.length === 4 && gone.openings.length === 2 && gone.dimensions.length === 3 && (gone.freeDimensions ?? []).length === 0, `${gone.walls.length} walls, ${gone.openings.length} openings, ${gone.dimensions.length} hosted dimensions, ${(gone.freeDimensions ?? []).length} free`);
    await t.undo();
    const back = await storedProject(page);
    ok("one Undo brings all of it back, the reference included", withoutRevisions({ ...back, revision: 0 }) === withoutRevisions({ ...before, revision: 0 }) && back.freeDimensions[0].aRef?.id === id["Wall 1"]);
    // A reference line and a dimension on its ends.
    await t.tool("Line");
    await t.click([1000, 5000]); await t.click([3000, 5000]);
    const withLine = await storedProject(page), line = withLine.lines.at(-1);
    ok("a reference line is drawn with two clicks", line && nearPoint(line.a, [1000, 5000]) && nearPoint(line.b, [3000, 5000]), JSON.stringify(line));
    const onLine = await t.placeFree([1000, 5000], [3000, 5000]);
    ok("a free dimension placed on the two ends of the line follows them", onLine?.aRef?.id === line.id && onLine?.aRef?.end === "a" && onLine?.bRef?.end === "b", JSON.stringify(onLine));
    await t.tool("Select");
    await t.pickFromList(line.id);
    const beforeLine = await storedProject(page);
    await page.getByRole("button", { name: "Delete selected element", exact: true }).click(); await page.waitForTimeout(500);
    const lineText = await t.dialog.innerText();
    ok("deleting the line asks first and says it also removes the dimension that follows it", /Delete this reference line\? This also removes 1 dimension that follows it\./.test(lineText), lineText);
    await t.dialog.getByRole("button", { name: "Confirm design change", exact: true }).click(); await page.waitForTimeout(800);
    const afterLine = await storedProject(page);
    ok("Confirm removed the line and its dimension, and left the dimension on wall 1", afterLine.lines.length === 0 && afterLine.freeDimensions.length === 1 && afterLine.freeDimensions[0].id === dim.id, JSON.stringify(afterLine.freeDimensions?.map((d) => d.id)));
    await t.undo();
    ok("one Undo brings the line and its dimension back", withoutRevisions({ ...(await storedProject(page)), revision: 0 }) === withoutRevisions({ ...beforeLine, revision: 0 }));
  },

  async stop({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    const dim = await t.placeFree([0, 0], [9000, 0]);
    await t.tool("Select");
    await t.pickFromList(dim.id);
    ok("the dimension is selected and its inspector offers Stop following the drawing", (await t.stopButton.count()) === 1 && /follows the start of Wall 1/.test(await t.note()), await t.note());
    const before = await storedProject(page);
    await t.stopButton.scrollIntoViewIfNeeded(); await t.stopButton.click(); await page.waitForTimeout(700);
    const stopped = await storedProject(page), free = stopped.freeDimensions.find((d) => d.id === dim.id);
    ok("pressing it kept the two points and dropped both references", nearPoint(free.a, [0, 0]) && nearPoint(free.b, [9000, 0]) && !("aRef" in free) && !("bRef" in free), JSON.stringify(free));
    ok("the inspector now says both points are fixed numbers", /Both points are fixed numbers/.test(await t.note()), await t.note());
    await t.showPlan();
    await shot(page, vp.name, "04-stopped-following.png", "the inspector of the free dimension after Stop following the drawing: 'Both points are fixed numbers, so the reading does not change when the drawing does.'");
    await t.pickFromList(id["Wall 1"]);
    await t.fill("End X mm", 9500);
    const edited = await storedProject(page), freeAfter = edited.freeDimensions.find((d) => d.id === dim.id);
    ok("typing End X 9500 for wall 1 now leaves the dimension at 9000", nearPoint(freeAfter.b, [9000, 0]) && (await t.reading(dim.id)) === "9000", `${JSON.stringify(freeAfter.b)} ${await t.reading(dim.id)}`);
    await t.undo(); await t.undo();
    const restored = await storedProject(page);
    ok("two Undos give back the references", restored.freeDimensions[0].aRef?.end === "a" && withoutRevisions({ ...restored, revision: 0 }) === withoutRevisions({ ...before, revision: 0 }));
  },

  async fixed({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    const dim = await t.placeFree([1500, 2000], [4500, 2000]);
    ok("two clicks on empty paper make a dimension with fixed points and no references", dim && nearPoint(dim.a, [1500, 2000]) && nearPoint(dim.b, [4500, 2000]) && !dim.aRef && !dim.bRef, JSON.stringify(dim));
    ok("it reads 3000 and its inspector says both points are fixed numbers", (await t.reading(dim.id)) === "3000" && /Both points are fixed numbers/.test(await t.note()), `${await t.reading(dim.id)} | ${await t.note()}`);
    ok("and offers no Stop button, since there is nothing to stop", (await t.stopButton.count()) === 0);
    await t.showPlan();
    await shot(page, vp.name, "05-fixed-dimension.png", "the plan with a free dimension placed on empty paper inside the STUDIO room reading 3000, and its inspector: Both points are fixed numbers");
    await t.tool("Select");
    await t.pickFromList(id["Wall 1"]);
    await t.fill("End X mm", 9500);
    const after = await storedProject(page), free = after.freeDimensions.find((d) => d.id === dim.id);
    ok("editing wall 1 leaves it where it was picked", nearPoint(free.a, [1500, 2000]) && nearPoint(free.b, [4500, 2000]) && (await t.reading(dim.id)) === "3000");
  },

  async moved({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    const dim = await t.placeFree([0, 0], [9000, 0]);
    ok("a dimension is placed on the ends of wall 1", dim?.aRef?.id === id["Wall 1"] && dim?.bRef?.id === id["Wall 1"], JSON.stringify(dim));
    await t.tool("Select");
    await t.pickFromList(id["Wall 1"]);
    const before = await storedProject(page);
    const summary = page.locator("details.arch-transform > summary");
    ok("the Move, rotate, scale or copy section (C-08) is in the inspector", (await summary.count()) === 1);
    await summary.scrollIntoViewIfNeeded(); await summary.click(); await page.waitForTimeout(300);
    await t.fill("Move by", "0,500");
    const ask = page.getByRole("button", { name: "Move" + ELL, exact: true });
    await ask.scrollIntoViewIfNeeded(); await ask.click(); await page.waitForTimeout(500);
    const preview = page.getByTestId("affected-items-preview"), text = await preview.innerText();
    ok("the preview lists wall 1 and the dimension that follows it as changed", /Wall 1/.test(text) && /Free dimension/.test(text) && (await preview.getAttribute("data-count")) === "2", text);
    ok("and does not call the dimension loose: it is attached, so it goes with the wall", !/not attached/.test(text), text);
    await preview.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "06-move-wall-with-its-dimension.png", "the inspector with Move by 0,500 typed for wall 1 and the preview listing two changed items, Wall 1 and the Free dimension that follows it, with Move and Cancel; there is no note that a dimension stays behind");
    await preview.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(800);
    const after = await storedProject(page), wall = after.walls.find((w) => w.id === id["Wall 1"]), free = after.freeDimensions.find((d) => d.id === dim.id);
    ok("Apply moved wall 1 down by 500 mm and the dimension's two points with it, and it still reads 9000", nearPoint(wall.a, [0, 500]) && nearPoint(wall.b, [9000, 500]) && nearPoint(free.a, [0, 500]) && nearPoint(free.b, [9000, 500]) && (await t.reading(dim.id)) === "9000", `${JSON.stringify([wall.a, free.a, free.b])} ${await t.reading(dim.id)}`);
    await t.showPlan();
    await shot(page, vp.name, "07-wall-and-dimension-moved.png", "the plan after the move: wall 1 and its window 500 mm lower, the free dimension 500 mm lower with it, still reading 9000");
    await t.undo();
    ok("one Undo gives all of it back", withoutRevisions({ ...(await storedProject(page)), revision: 0 }) === withoutRevisions({ ...before, revision: 0 }));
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
  console.log((red ? "ATTACHED DIMENSIONS RED RUN " : "ATTACHED DIMENSIONS GREEN RUN ") + evidence.result);
}
