// C-07 and U-10 browser journey: window and crossing selection, add and toggle, select all of a kind, "mixed" values, a batch edit and a batch delete that show what they will change before they change it.
// Four scenarios, each in its own browser context from a freshly loaded demonstration design:
//   marquee   a window dragged to the right takes what the plan draws wholly inside it; a crossing dragged to the left takes what touches it; shift adds, control toggles; Select all of a kind; Escape; a click still selects one object
//   batch     a batch edit lists the exact objects before it applies, Cancel changes nothing, Apply is one change that one Undo takes back, and a batch the design refuses cannot be applied
//   delete    deleting a selection lists what depends on it first (a wall takes the openings and dimensions it hosts); Apply removes them all; one Undo brings them back
//   heading   the Design objects heading counts the objects it lists
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Drags, presses and clicks are real pointer events with real shift and control key state; typing is real keyboard input. The expected sets are
// the ones architect.test.ts pins for the same rectangles; here the screen must give the same sets.
//
//   node selection-batch.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node selection-batch.mjs [http://127.0.0.1:8127/] --expect-red  against the previous ArchitectWorkspace.tsx, ArchitectInspector.tsx and DrawingPrimitives.tsx: every scenario must fail a check
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { join, resolve } from "node:path";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["marquee", "batch", "delete", "heading"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "selection-batch.red.json" : "selection-batch.json");
const runsDir = red ? "runs-red" : "runs";
const SOURCE_PATHS = ["src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/ArchitectInspector.tsx", "src/studio/architect/DrawingPrimitives.tsx", "src/studio/architect/selection.ts", "src/studio/architect/batchEdit.ts", "src/studio/architect/MultiSelectionPanel.tsx", "src/studio/AffectedItemsPreview.tsx"];

// The rectangles, in design millimetres. The demonstration is a 9000 by 6000 plan: four outer walls, one inner wall at x 6000, the STUDIO and WORKSHOP rooms.
const RIGHT_HALF = { a: [5500, -400], b: [9400, 6400] }; // dragged to the right: a window; dragged to the left: a crossing
const STUDIO_BOX = { a: [2500, 2500], b: [3500, 3500] }; // holds the STUDIO tag's anchor point (3000, 3000) and nothing else
const EMPTY_PLAN = [-1200, -1200]; // outside the drawing

// ---- the page --------------------------------------------------------------------------------------------------------------------------------
const storedProject = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
/** The design with every revision number taken out, as text: two states are the same design when this is the same. */
const withoutRevisions = (project) => JSON.stringify(project, (key, value) => (key === "revision" ? undefined : value));

function tools(page) {
  const plan = page.locator("svg.architect-plan");
  const t = {
    plan,
    screen: (mm) => plan.evaluate((svg, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, mm),
    async showPlan() { await plan.evaluate((svg) => svg.scrollIntoView({ block: "center" })); await page.waitForTimeout(400); },
    /** A real drag on the plan between two design points, with the modifier keys held. `during` runs while the button is still down. */
    async drag(a, b, { shift = false, ctrl = false, during = null } = {}) {
      await t.showPlan();
      const pa = await t.screen(a), pb = await t.screen(b);
      if (shift) await page.keyboard.down("Shift");
      if (ctrl) await page.keyboard.down("Control");
      await page.mouse.move(pa.x, pa.y); await page.mouse.down();
      await page.mouse.move((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, { steps: 6 });
      await page.mouse.move(pb.x, pb.y, { steps: 6 });
      if (during) await during();
      await page.mouse.up();
      if (ctrl) await page.keyboard.up("Control");
      if (shift) await page.keyboard.up("Shift");
      await page.waitForTimeout(400);
    },
    /** A real click at a design point, with the modifier keys held. */
    async click(at, { shift = false, ctrl = false } = {}) {
      await t.showPlan();
      const p = await t.screen(at);
      if (shift) await page.keyboard.down("Shift");
      if (ctrl) await page.keyboard.down("Control");
      await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up();
      if (ctrl) await page.keyboard.up("Control");
      if (shift) await page.keyboard.up("Shift");
      await page.waitForTimeout(400);
    },
    /** The ids the Design objects list shows as selected (every kind except the section line is in it). */
    selectedIds: () => page.locator('.arch-design-tree button[aria-pressed="true"]').evaluateAll((buttons) => buttons.map((b) => b.getAttribute("data-id"))),
    labels: () => page.locator('.arch-design-tree button[aria-pressed="true"]').evaluateAll((buttons) => buttons.map((b) => b.textContent.trim().replace(/ [0-9a-f]{6}$/, "")).sort()),
    status: async () => (await page.getByTestId("selection-status").innerText().catch(() => "")).trim(),
    inspectorTitle: () => page.locator(".arch-inspector header h2").innerText(),
    async start() {
      await openDesignWorkspace(page);
      await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
      await plan.waitFor();
    },
    /** Ids of the demonstration's objects by the words a person reads: wall names, opening tags, room tag names, grid labels. */
    async ids() {
      const project = await storedProject(page);
      const map = {};
      for (const w of project.walls) map[w.name] = w.id;
      for (const o of project.openings) map[o.tag] = o.id;
      for (const r of project.roomTags) map[r.name] = r.id;
      for (const g of project.grids) map["Grid " + g.label] = g.id;
      map["Ground slab"] = project.slabs[0].id;
      map.dimensionsOn = (wallName) => project.dimensions.filter((d) => d.wallId === map[wallName]).map((d) => d.id);
      return map;
    },
    async setBatchField(label, value) {
      const box = page.getByLabel(label, { exact: true });
      await box.scrollIntoViewIfNeeded(); await box.click();
      await page.keyboard.press("Control+A"); await page.keyboard.type(String(value));
      await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    },
    preview: page.getByTestId("affected-items-preview"),
    previewIds: () => page.getByTestId("affected-items-preview").locator("li").evaluateAll((items) => items.map((li) => li.getAttribute("data-id")).sort()),
    async showPreview() { await page.getByTestId("affected-items-preview").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    undoButton: page.getByRole("button", { name: /^Undo:/ }),
  };
  return t;
}

const evidence = makeEvidence({ schema: "xray.c07.selection-batch/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// ---- the scenarios ---------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async marquee({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    // A window to the right takes what is drawn wholly inside it.
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b, {
      during: async () => {
        const rect = page.locator("rect.arch-marquee"), mode = (await rect.count()) === 1 ? await rect.getAttribute("data-mode") : "no marquee is drawn";
        ok("while the pointer is dragged to the right a solid window rectangle is drawn", mode === "window", String(mode));
        await shot(page, vp.name, "01-window-in-progress.png", "the plan with a window rectangle being dragged to the right across the right half of the demonstration, the button still down");
      },
    });
    ok("the window took wall 2, wall 5, the door in wall 5 and the WORKSHOP tag, and nothing else", same(await t.selectedIds(), [id["Wall 2"], id["Wall 5"], id.D02, id.WORKSHOP]), JSON.stringify(await t.labels()));
    ok("the status line and the inspector say the same", (await t.status()) === "Selected: 2 walls, 1 opening, 1 room tag" && (await t.inspectorTitle()) === "4 objects selected", `${await t.status()} | ${await t.inspectorTitle()}`);
    ok("the marquee is gone when the button is up", (await page.locator("rect.arch-marquee").count()) === 0);
    // A click on the empty plan clears it.
    await t.click(EMPTY_PLAN);
    ok("a click on the empty plan clears the selection", (await t.selectedIds()).length === 0 && (await t.status()) === "", await t.status());
    // A crossing to the left takes what touches it.
    await t.drag(RIGHT_HALF.b, RIGHT_HALF.a, {
      during: async () => {
        const rect = page.locator("rect.arch-marquee"), mode = (await rect.count()) === 1 ? await rect.getAttribute("data-mode") : "no marquee is drawn";
        ok("while the pointer is dragged to the left a dashed crossing rectangle is drawn", mode === "crossing", String(mode));
      },
    });
    const crossing = [id["Wall 1"], id["Wall 2"], id["Wall 3"], id["Wall 5"], id.D02, id["Ground slab"], id.WORKSHOP, id["Grid 1"], id["Grid 2"], id["Grid B"], ...id.dimensionsOn("Wall 1"), ...id.dimensionsOn("Wall 2"), ...id.dimensionsOn("Wall 3")];
    ok("the same rectangle dragged to the left took walls 1, 2, 3 and 5, the door, the slab, the WORKSHOP tag, three grid lines and the three dimensions on walls 1, 2 and 3", same(await t.selectedIds(), crossing), JSON.stringify(await t.labels()));
    ok("and the section line, which has no entry in the list, so the status line counts it", (await t.status()) === "Selected: 4 walls, 1 opening, 1 slab, 3 grid lines, 1 room tag, 3 dimensions, 1 section line", await t.status());
    ok("it left wall 4, the STUDIO tag, the window W01 and the door D01 alone", ![id["Wall 4"], id.STUDIO, id.W01, id.D01].some((x) => crossing.includes(x)) && !(await t.selectedIds()).some((x) => [id["Wall 4"], id.STUDIO, id.W01, id.D01].includes(x)));
    await shot(page, vp.name, "02-crossing-selection.png", "the demonstration after the crossing was released: every object it touched is drawn in the selection colour, the status line counts them, and the inspector lists them by kind");
    // Shift adds, control toggles.
    await t.click(EMPTY_PLAN);
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    await t.drag(STUDIO_BOX.a, STUDIO_BOX.b, { shift: true });
    ok("a window dragged with shift held added the STUDIO tag to the four already selected", same(await t.selectedIds(), [id["Wall 2"], id["Wall 5"], id.D02, id.WORKSHOP, id.STUDIO]) && (await t.status()) === "Selected: 2 walls, 1 opening, 2 room tags", await t.status());
    await t.drag(STUDIO_BOX.a, STUDIO_BOX.b, { ctrl: true });
    ok("the same window dragged with control held toggled it out again", same(await t.selectedIds(), [id["Wall 2"], id["Wall 5"], id.D02, id.WORKSHOP]), JSON.stringify(await t.labels()));
    await t.click([1000, 1000], { ctrl: true });
    ok("control and a click on the slab toggled the slab in", (await t.selectedIds()).includes(id["Ground slab"]) && (await t.selectedIds()).length === 5, JSON.stringify(await t.labels()));
    await t.click([1000, 1000], { ctrl: true });
    ok("and a second control click toggled it out", !(await t.selectedIds()).includes(id["Ground slab"]) && (await t.selectedIds()).length === 4);
    // Escape clears a multiple selection.
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    ok("Escape clears a selection of several objects", (await t.selectedIds()).length === 0, await t.status());
    // Select all of a kind.
    await page.locator("details.arch-select-kinds > summary").click(); await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Select all walls (5)" }).click(); await page.waitForTimeout(300);
    ok("Select all walls took all five walls", same(await t.selectedIds(), ["Wall 1", "Wall 2", "Wall 3", "Wall 4", "Wall 5"].map((n) => id[n])) && (await t.status()) === "Selected: 5 walls", await t.status());
    await page.keyboard.down("Shift");
    await page.getByRole("button", { name: "Select all openings (3)" }).click();
    await page.keyboard.up("Shift"); await page.waitForTimeout(300);
    ok("with shift held Select all openings added the three openings to them", (await t.status()) === "Selected: 5 walls, 3 openings", await t.status());
    // A plain click still selects one object.
    await t.click([1000, 1000]);
    ok("a plain click on the slab selects the slab alone and the inspector shows it as one object", same(await t.selectedIds(), [id["Ground slab"]]) && (await t.inspectorTitle()) === "Ground slab" && (await page.getByTestId("multi-selection").count()) === 0, await t.inspectorTitle());
  },

  async batch({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    const before = await storedProject(page);
    ok("the demonstration has all five walls at 2700 mm", before.walls.every((w) => w.height === 2700));
    const heights = page.getByLabel("Wall height mm (walls)", { exact: true });
    const hasHeights = (await heights.count()) === 1;
    ok("the two selected walls share a height, so the field shows it and is not marked mixed", hasHeights && (await heights.inputValue()) === "2700" && (await heights.getAttribute("data-mixed")) === null, hasHeights ? await heights.inputValue() : "there is no batch field for the walls");
    // Asking for a change shows the preview and changes nothing.
    await t.setBatchField("Wall height mm (walls)", 3000);
    ok("setting the height shows the preview, which lists exactly the two walls by id", (await t.preview.count()) === 1 && same(await t.previewIds(), [id["Wall 2"], id["Wall 5"]]), JSON.stringify(await t.previewIds()));
    ok("it counts them and says nothing has changed yet", (await t.preview.getAttribute("data-count")) === "2" && /2 items will change\. Nothing has changed yet\./.test(await t.preview.innerText()), await t.preview.innerText());
    ok("and it shows what happens to each", /height 2700/.test(await t.preview.innerText()) && /3000/.test(await t.preview.innerText()), await t.preview.innerText());
    ok("while the preview is shown the saved design has not changed", withoutRevisions(await storedProject(page)) === withoutRevisions(before) && (await storedProject(page)).revision === before.revision);
    // Cancel.
    await t.preview.getByRole("button", { name: "Cancel" }).click(); await page.waitForTimeout(300);
    ok("Cancel removes the preview and leaves the design exactly as it was", (await t.preview.count()) === 0 && (await storedProject(page)).revision === before.revision && withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    // Apply.
    await t.setBatchField("Wall height mm (walls)", 3000);
    await t.showPreview();
    await shot(page, vp.name, "03-batch-preview.png", "the inspector with a batch edit waiting: Wall height 3000 for the two selected walls, the preview listing the two walls by id and label with what changes, the count, and the Apply and Cancel buttons; nothing has changed yet");
    await t.preview.getByRole("button", { name: "Apply" }).click(); await page.waitForTimeout(700);
    const after = await storedProject(page);
    ok("Apply set walls 2 and 5 to 3000 mm and left the other three at 2700", after.walls.filter((w) => w.height === 3000).map((w) => w.id).sort().join() === [id["Wall 2"], id["Wall 5"]].sort().join() && after.walls.filter((w) => w.height === 2700).length === 3, JSON.stringify(after.walls.map((w) => [w.name, w.height])));
    ok("it was one saved change", after.revision === before.revision + 1, `${before.revision} to ${after.revision}`);
    ok("the preview is gone and the two walls are still selected", (await t.preview.count()) === 0 && same(await t.selectedIds(), [id["Wall 2"], id["Wall 5"], id.D02, id.WORKSHOP]));
    ok("Undo names the change", (await t.undoButton.getAttribute("aria-label")) === "Undo: edit 2 walls", String(await t.undoButton.getAttribute("aria-label")));
    await t.undoButton.click(); await page.waitForTimeout(700);
    ok("one Undo gives back the design as it was before the batch", withoutRevisions(await storedProject(page)) === withoutRevisions(before), JSON.stringify((await storedProject(page)).walls.map((w) => w.height)));
    // A batch the design refuses.
    await t.click(EMPTY_PLAN);
    await page.locator("details.arch-select-kinds > summary").click(); await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Select all openings (3)" }).click(); await page.waitForTimeout(300);
    const widths = page.getByLabel("Opening width mm (openings)", { exact: true });
    ok("the three openings have different widths, so the field is empty and reads mixed", (await widths.inputValue()) === "" && (await widths.getAttribute("placeholder")) === "mixed" && (await widths.getAttribute("data-mixed")) === "true");
    await shot(page, vp.name, "04-mixed-values.png", "the inspector with all three openings selected: the Opening width field is empty with the word mixed because the widths differ (1800, 870 and 2400 mm)");
    await t.setBatchField("Opening width mm (openings)", 0);
    ok("a width of zero is previewed with the design's own refusal in words, listing the three openings it would have changed", (await t.preview.count()) === 1 && /width/i.test(await t.preview.getByRole("alert").innerText()) && /was not changed/.test(await t.preview.getByRole("alert").innerText()) && (await t.preview.getAttribute("data-count")) === "3", await t.preview.innerText());
    ok("Apply is not offered for it", await t.preview.getByRole("button", { name: "Apply" }).isDisabled());
    ok("and the saved design is unchanged", withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    await t.preview.getByRole("button", { name: "Cancel" }).click(); await page.waitForTimeout(300);
    // A width the design accepts: listed with before and after.
    await t.setBatchField("Opening width mm (openings)", 900);
    ok("a width of 900 is previewed without a refusal for the same three openings", (await t.preview.count()) === 1 && (await t.preview.getByRole("alert").count()) === 0 && same(await t.previewIds(), [id.D01, id.D02, id.W01]) && !(await t.preview.getByRole("button", { name: "Apply" }).isDisabled()), await t.preview.innerText());
  },

  async delete({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    const before = await storedProject(page);
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    await page.keyboard.press("Delete"); await page.waitForTimeout(500);
    ok("Delete with four objects selected shows a preview instead of deleting", (await t.preview.count()) === 1 && withoutRevisions(await storedProject(page)) === withoutRevisions(before), String(await t.preview.count()));
    const expected = [id["Wall 2"], id["Wall 5"], id.D02, id.WORKSHOP, ...id.dimensionsOn("Wall 2")];
    ok("it lists the four selected objects and the dimension on wall 2, which goes with its wall", same(await t.previewIds(), expected) && (await t.preview.getAttribute("data-count")) === "5", JSON.stringify(await t.previewIds()));
    await t.showPreview();
    await shot(page, vp.name, "05-delete-preview.png", "the inspector with a batch delete waiting: the preview lists wall 2, wall 5, the door D02, the WORKSHOP tag and the dimension on wall 2 (which was not selected but goes with its wall), the count and the Delete and Cancel buttons");
    await t.preview.getByRole("button", { name: "Cancel" }).click(); await page.waitForTimeout(300);
    ok("Cancel leaves everything in place", (await t.preview.count()) === 0 && withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    await page.locator(".arch-multi-actions").getByRole("button", { name: /^Delete 4 selected/ }).click(); await page.waitForTimeout(400);
    await t.preview.getByRole("button", { name: "Delete" }).click(); await page.waitForTimeout(800);
    const after = await storedProject(page);
    ok("Delete removed walls 2 and 5, the door D02, the WORKSHOP tag and the dimension on wall 2, and nothing else", after.walls.length === 3 && after.openings.length === 2 && after.roomTags.length === 1 && after.dimensions.length === 3 && !after.walls.some((w) => [id["Wall 2"], id["Wall 5"]].includes(w.id)) && !after.openings.some((o) => o.id === id.D02), JSON.stringify([after.walls.length, after.openings.length, after.roomTags.length, after.dimensions.length]));
    ok("it was one saved change, and the selection is empty", after.revision === before.revision + 1 && (await t.selectedIds()).length === 0 && (await t.status()) === "");
    ok("Undo names it", /^Undo: remove /.test((await t.undoButton.getAttribute("aria-label")) ?? ""), String(await t.undoButton.getAttribute("aria-label")));
    await t.undoButton.click(); await page.waitForTimeout(700);
    ok("one Undo brings back all five objects: the design equals the one before the delete", withoutRevisions(await storedProject(page)) === withoutRevisions(before));
  },

  async heading({ page, t, ok, vp }) {
    await t.start();
    const summary = page.locator(".arch-design-tree > summary");
    const listed = await page.locator(".arch-design-tree button").count();
    const heading = (await summary.innerText()).trim();
    const project = await storedProject(page);
    const stored = project.walls.length + project.openings.length + project.slabs.length + project.roofs.length + project.lines.length + project.circles.length + project.arcs.length + project.grids.length + project.roomTags.length + project.dimensions.length + (project.freeDimensions ?? []).length;
    ok("the Design objects list holds every stored object of the design", listed === stored && stored === 20, `${listed} listed, ${stored} stored`);
    ok("and its heading counts what it lists", heading === `Design objects (${listed})`, heading);
    await summary.scrollIntoViewIfNeeded(); await summary.click(); await page.waitForTimeout(300);
    await page.locator(".arch-design-tree").evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "06-design-objects-heading.png", "the Design objects list opened in the inspector: its heading and the objects under it, every wall, opening, slab, roof, dimension, grid line and room tag of the design");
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
  console.log((red ? "SELECTION BATCH RED RUN " : "SELECTION BATCH GREEN RUN ") + evidence.result);
}
