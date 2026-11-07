// C-08 browser journey: move, rotate, scale and copy the selected objects by typed values, with the preview before anything changes and one Undo after.
// Five scenarios, each in its own browser context from a freshly loaded demonstration design:
//   move     a window selects walls 2 and 5, the door in wall 5 and the WORKSHOP tag; "Move by" 500,250 shows what it would change, Cancel changes nothing, Apply moves exactly that far and keeps every id
//            (the door and the dimension a wall hosts come with it), one Undo gives the design back; a polar entry (1200<90) works; a move of nothing and an unreadable entry are refused in words
//   turn     a quarter turn about a typed point lands on exact coordinates; a scale by 1.5 moves things and the door keeps its place along its wall in proportion; a scale that would leave a door outside
//            its wall is refused with the design's own words and cannot be applied
//   copy     a row of three copies of wall 1 adds three walls with their windows and dimensions, new ids, the next free names and tags, selects the copies, and one Undo removes all nine objects; copies
//            round a point turn the wall about it
//   hosted   a door selected without its wall cannot be moved on its own and says why; selected with its wall it comes along
//   length   a wall turned 30 degrees has ends that are not whole numbers; the inspector's Wall length field reads 6000, not 6000.000000312 (w-quality's report of 4676.225999999999)
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Drags and clicks are real pointer events; typing is real keyboard input.
//
//   node transforms.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node transforms.mjs [http://127.0.0.1:8127/] --expect-red  against the previous ArchitectInspector.tsx (no panel): every scenario must fail a check
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { join, resolve } from "node:path";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["move", "turn", "copy", "hosted", "length"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const outArg = (process.argv.find((a) => a.startsWith("--out=")) ?? "").slice(6); // where the result goes, for a run that is not one of the two committed ones (the targeted red run of the length display)
const resultPath = outArg ? resolve(outArg) : join(import.meta.dirname, red ? "transforms.red.json" : "transforms.json");
const runsDir = (process.argv.find((a) => a.startsWith("--runs=")) ?? "").slice(7) || (red ? "runs-red" : "runs"); // --runs=<folder> keeps the captures of a targeted run apart from the two committed ones
const SOURCE_PATHS = ["src/studio/architect/transforms.ts", "src/studio/architect/TransformPanel.tsx", "src/studio/architect/ArchitectInspector.tsx", "src/studio/architect/transformPanel.css", "src/studio/architect/displayNumbers.ts", "src/studio/architect/batchEdit.ts", "src/studio/architect/dimensionAnchors.ts"];
const ELL = String.fromCharCode(0x2026); // the ellipsis on the buttons that ask for a preview
const ARROW = String.fromCharCode(0x2192); // the arrow between where an end was and where it will be

// The rectangle, in design millimetres. The demonstration is a 9000 by 6000 plan: four outer walls, one inner wall at x 6000, the STUDIO and WORKSHOP rooms.
const RIGHT_HALF = { a: [5500, -400], b: [9400, 6400] }; // dragged to the right: a window; it takes wall 2, wall 5, the door D02 in wall 5 and the WORKSHOP tag

// ---- the page --------------------------------------------------------------------------------------------------------------------------------
const storedProject = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
/** The design with every revision number taken out, as text: two states are the same design when this is the same. */
const withoutRevisions = (project) => JSON.stringify(project, (key, value) => (key === "revision" ? undefined : value));
const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
const nearPoint = (p, q, tolerance = 1e-6) => Array.isArray(p) && near(p[0], q[0], tolerance) && near(p[1], q[1], tolerance);

function tools(page) {
  const plan = page.locator("svg.architect-plan");
  const t = {
    plan,
    screen: (mm) => plan.evaluate((svg, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, mm),
    scale: () => plan.evaluate((svg) => svg.getScreenCTM().a),
    async showPlan() { await plan.evaluate((svg) => svg.scrollIntoView({ block: "center" })); await page.waitForTimeout(400); },
    /** A real drag on the plan between two design points. */
    async drag(a, b) {
      await t.showPlan();
      const pa = await t.screen(a), pb = await t.screen(b);
      await page.mouse.move(pa.x, pa.y); await page.mouse.down();
      await page.mouse.move((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, { steps: 6 });
      await page.mouse.move(pb.x, pb.y, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(400);
    },
    /** A real click at a design point. */
    async click(at) {
      await t.showPlan();
      const p = await t.screen(at);
      await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up();
      await page.waitForTimeout(400);
    },
    /** The box the plan draws one object in, in pixels from the plan's own top left corner (so scrolling the page does not change it). */
    drawnBox: (id) => plan.evaluate((svg, wanted) => {
      const origin = svg.getBoundingClientRect(), boxes = [...svg.querySelectorAll(`[data-entity-id="${wanted}"]`)].map((e) => e.getBoundingClientRect());
      return boxes.length ? { left: Math.min(...boxes.map((b) => b.left)) - origin.left, top: Math.min(...boxes.map((b) => b.top)) - origin.top, right: Math.max(...boxes.map((b) => b.right)) - origin.left, bottom: Math.max(...boxes.map((b) => b.bottom)) - origin.top } : null;
    }, id),
    /** The ids the Design objects list shows as selected (every kind except the section line is in it). */
    selectedIds: () => page.locator('.arch-design-tree button[aria-pressed="true"]').evaluateAll((buttons) => buttons.map((b) => b.getAttribute("data-id"))),
    status: async () => (await page.getByTestId("selection-status").innerText().catch(() => "")).trim(),
    async start() {
      await openDesignWorkspace(page);
      await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
      await plan.waitFor();
    },
    /** Ids of the demonstration's objects by the words a person reads. */
    async ids() {
      const project = await storedProject(page);
      const map = {};
      for (const w of project.walls) map[w.name] = w.id;
      for (const o of project.openings) map[o.tag] = o.id;
      for (const r of project.roomTags) map[r.name] = r.id;
      return map;
    },
    panel: page.getByTestId("transform-panel"),
    async openPanel() {
      const summary = page.locator("details.arch-transform > summary");
      if ((await summary.count()) === 0) return false;
      if ((await page.locator("details.arch-transform").getAttribute("open")) === null) { await summary.scrollIntoViewIfNeeded(); await summary.click(); await page.waitForTimeout(300); }
      return true;
    },
    async fill(label, value) {
      const box = page.getByLabel(label, { exact: true });
      await box.scrollIntoViewIfNeeded(); await box.click();
      await page.keyboard.press("Control+A"); await page.keyboard.type(String(value));
      await page.waitForTimeout(150);
    },
    async choose(label, value) { const box = page.getByLabel(label, { exact: true }); await box.scrollIntoViewIfNeeded(); await box.selectOption(value); await page.waitForTimeout(200); },
    async press(name) { const button = page.getByRole("button", { name, exact: true }); await button.scrollIntoViewIfNeeded(); await button.click(); await page.waitForTimeout(400); },
    preview: page.getByTestId("affected-items-preview"),
    previewIds: () => page.getByTestId("affected-items-preview").locator("li").evaluateAll((items) => items.map((li) => li.getAttribute("data-id")).sort()),
    previewLabels: () => page.getByTestId("affected-items-preview").locator("li").evaluateAll((items) => items.map((li) => li.querySelector("b").textContent.trim()).sort()),
    async showPreview() { await page.getByTestId("affected-items-preview").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    undoButton: page.getByRole("button", { name: /^Undo:/ }),
    problem: () => page.locator(".arch-transform-problem").innerText().catch(() => ""),
  };
  return t;
}

const evidence = makeEvidence({ schema: "xray.c08.transforms/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// ---- the scenarios ---------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async move({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    ok("a window dragged over the right half took wall 2, wall 5, the door D02 in wall 5 and the WORKSHOP tag", same(await t.selectedIds(), [id["Wall 2"], id["Wall 5"], id.D02, id.WORKSHOP]), JSON.stringify(await t.selectedIds()));
    const before = await storedProject(page), boxBefore = await t.drawnBox(id["Wall 5"]), scale = await t.scale();
    ok("the inspector has the Move, rotate, scale or copy panel", await t.openPanel());
    // Asking for a move shows the preview and changes nothing.
    await t.fill("Move by", "500,250");
    await t.press("Move" + ELL);
    ok("the preview lists exactly walls 2 and 5 and the WORKSHOP tag by id (the door and the dimension a wall hosts are stored against it, so they are not changed)", same(await t.previewIds(), [id["Wall 2"], id["Wall 5"], id.WORKSHOP]), JSON.stringify(await t.previewLabels()));
    ok("it counts them and says nothing has changed yet", (await t.preview.getAttribute("data-count")) === "3" && /3 items will change\. Nothing has changed yet\./.test(await t.preview.innerText()), await t.preview.innerText());
    ok("its title says what is done to what", /Move 2 walls, 1 opening, 1 room tag by 500, 250 mm/.test(await t.preview.innerText()), await t.preview.innerText());
    ok("each wall shows where its ends were and where they will be, and the WORKSHOP tag its point", new RegExp(`Wall 2 a 9000, 0 ${ARROW} 9500, 250, b 9000, 6000 ${ARROW} 9500, 6250`).test(await t.preview.innerText()) && new RegExp(`WORKSHOP point 7500, 3000 ${ARROW} 8000, 3250`).test(await t.preview.innerText()), await t.preview.innerText());
    ok("it warns that the closed rooms will change, because only part of the building moves", /The closed rooms on Ground change: 2 before, 0 after\./.test(await t.preview.innerText()), await t.preview.innerText());
    ok("while the preview is shown the saved design has not changed", withoutRevisions(await storedProject(page)) === withoutRevisions(before) && (await storedProject(page)).revision === before.revision);
    await t.showPreview();
    await shot(page, vp.name, "01-move-preview.png", "the inspector with the Move panel open: Move by 500,250 typed, and the preview under it listing walls 2 and 5 and the WORKSHOP tag with their ids, the count of 3 and the words that nothing has changed yet, with Move and Cancel");
    await t.preview.getByRole("button", { name: "Cancel" }).click(); await page.waitForTimeout(300);
    ok("Cancel removes the preview and leaves the design exactly as it was", (await t.preview.count()) === 0 && (await storedProject(page)).revision === before.revision && withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    // Apply.
    await t.press("Move" + ELL);
    await t.preview.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(700);
    const after = await storedProject(page), wall = (p, name) => p.walls.find((w) => w.id === id[name]);
    ok("Apply moved wall 2 by exactly 500 across and 250 down", nearPoint(wall(after, "Wall 2").a, [9500, 250]) && nearPoint(wall(after, "Wall 2").b, [9500, 6250]), JSON.stringify([wall(after, "Wall 2").a, wall(after, "Wall 2").b]));
    ok("and wall 5, and the WORKSHOP tag", nearPoint(wall(after, "Wall 5").a, [6500, 250]) && nearPoint(wall(after, "Wall 5").b, [6500, 6250]) && nearPoint(after.roomTags.find((r) => r.id === id.WORKSHOP).point, [8000, 3250]));
    const plain = (e) => JSON.stringify({ ...e, revision: 0 });
    ok("every id is still there and the walls that were not selected are as they were", JSON.stringify(after.walls.map((w) => w.id)) === JSON.stringify(before.walls.map((w) => w.id)) && ["Wall 1", "Wall 3", "Wall 4"].every((n) => plain(wall(after, n)) === plain(wall(before, n))));
    ok("the door in wall 5 and the dimensions came with their walls: they are stored against the wall and were not touched", JSON.stringify(after.openings.map(plain)) === JSON.stringify(before.openings.map(plain)) && JSON.stringify(after.dimensions.map(plain)) === JSON.stringify(before.dimensions.map(plain)));
    ok("it was one saved change", after.revision === before.revision + 1, `${before.revision} to ${after.revision}`);
    const boxAfter = await t.drawnBox(id["Wall 5"]);
    ok("the plan draws wall 5 500 mm to the right and 250 mm lower", Math.abs(boxAfter.left - boxBefore.left - 500 * scale) < 1.5 && Math.abs(boxAfter.top - boxBefore.top - 250 * scale) < 1.5, JSON.stringify({ dx: boxAfter.left - boxBefore.left, wantedDx: 500 * scale, dy: boxAfter.top - boxBefore.top, wantedDy: 250 * scale }));
    ok("the same four objects are still selected", same(await t.selectedIds(), [id["Wall 2"], id["Wall 5"], id.D02, id.WORKSHOP]));
    await t.showPlan();
    await shot(page, vp.name, "02-move-applied.png", "the plan after the move: walls 2 and 5 and the WORKSHOP tag are 500 mm to the right of and 250 mm below where they were, still in the selection colour, with the door D02 in wall 5 and the dimensions where their walls are");
    ok("Undo names the change", /^Undo: /.test((await t.undoButton.getAttribute("aria-label")) ?? ""), String(await t.undoButton.getAttribute("aria-label")));
    await t.undoButton.click(); await page.waitForTimeout(700);
    ok("one Undo gives back the design as it was", withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    // A polar entry, the way typed entry works in the drawing tools. (Undo clears the selection, so it is made again.)
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    await t.openPanel();
    await t.fill("Move by", "1200<90");
    await t.press("Move" + ELL);
    await t.preview.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(700);
    const polar = await storedProject(page);
    ok("1200<90 moved wall 5 by 1200 mm along +Y and no sideways (a quarter turn lands on exact values, not 6.1e-17 of drift)", nearPoint(wall(polar, "Wall 5").a, [6000, 1200]) && wall(polar, "Wall 5").a[0] === 6000, JSON.stringify(wall(polar, "Wall 5").a));
    await t.undoButton.click(); await page.waitForTimeout(700);
    ok("and Undo gives it back", withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    // Requests that are not requests.
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    const savedRevision = (await storedProject(page)).revision;
    await t.openPanel();
    await t.fill("Move by", "0,0");
    await t.press("Move" + ELL);
    ok("a move of 0,0 is refused in words and cannot be applied", /A move of 0, 0 changes nothing\./.test(await t.preview.innerText()) && (await t.preview.getByRole("button", { name: "Move", exact: true }).isDisabled()), await t.preview.innerText());
    await t.preview.getByRole("button", { name: "Cancel" }).click(); await page.waitForTimeout(200);
    await t.fill("Move by", "abc");
    await t.press("Move" + ELL);
    ok("an entry that is not a step says how to type one and shows no preview", /Type a length/.test(await t.problem()) && (await t.preview.count()) === 0, await t.problem());
    ok("nothing was saved by either", withoutRevisions(await storedProject(page)) === withoutRevisions(before) && (await storedProject(page)).revision === savedRevision, `${savedRevision} then ${(await storedProject(page)).revision}`);
  },

  async turn({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    const before = await storedProject(page), wall = (p, name) => p.walls.find((w) => w.id === id[name]);
    ok("the Move, rotate, scale or copy panel is in the inspector", await t.openPanel());
    ok("the point to turn about says where it is when left empty: the centre of the selection", /centre of the selection \(\d+,\d+\)/.test((await page.getByLabel("About the point", { exact: true }).getAttribute("placeholder")) ?? ""), String(await page.getByLabel("About the point", { exact: true }).getAttribute("placeholder")));
    await t.fill("About the point", "4500,3000");
    await t.fill("Rotate by degrees", "90");
    await t.press("Rotate" + ELL);
    ok("the preview lists walls 2 and 5 and the WORKSHOP tag, and its title says the angle and the point", same(await t.previewIds(), [id["Wall 2"], id["Wall 5"], id.WORKSHOP]) && /Rotate 2 walls, 1 opening, 1 room tag by 90 degrees about 4500, 3000/.test(await t.preview.innerText()), await t.preview.innerText());
    ok("it says where wall 2's ends will be, and that the door in wall 5 turns with its wall", new RegExp(`Wall 2 a 9000, 0 ${ARROW} 7500, 7500, b 9000, 6000 ${ARROW} 1500, 7500`).test(await t.preview.innerText()) && /1 door or window hosted by the walls turns with them\./.test(await t.preview.innerText()), await t.preview.innerText());
    await t.showPreview();
    await shot(page, vp.name, "03-turn-preview.png", "the inspector with the Rotate by 90 degrees about 4500,3000 typed and the preview waiting: the two walls and the WORKSHOP tag with their ids, the count and Rotate and Cancel");
    await t.preview.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(700);
    const turned = await storedProject(page);
    ok("a quarter turn about 4500,3000 put wall 2 at 7500,7500 to 1500,7500 exactly", nearPoint(wall(turned, "Wall 2").a, [7500, 7500]) && nearPoint(wall(turned, "Wall 2").b, [1500, 7500]) && wall(turned, "Wall 2").a[0] === 7500, JSON.stringify([wall(turned, "Wall 2").a, wall(turned, "Wall 2").b]));
    ok("and wall 5 at 7500,4500 to 1500,4500, and the WORKSHOP tag at 4500,6000", nearPoint(wall(turned, "Wall 5").a, [7500, 4500]) && nearPoint(wall(turned, "Wall 5").b, [1500, 4500]) && nearPoint(turned.roomTags.find((r) => r.id === id.WORKSHOP).point, [4500, 6000]));
    ok("the walls are as long as they were", near(Math.hypot(wall(turned, "Wall 5").b[0] - wall(turned, "Wall 5").a[0], wall(turned, "Wall 5").b[1] - wall(turned, "Wall 5").a[1]), 6000));
    ok("the door D02 stays on wall 5 with the same offset and size: nothing about a door is a position", JSON.stringify({ ...turned.openings.find((o) => o.tag === "D02"), revision: 0 }) === JSON.stringify({ ...before.openings.find((o) => o.tag === "D02"), revision: 0 }));
    await t.showPlan();
    await shot(page, vp.name, "04-turn-applied.png", "the plan after the quarter turn about 4500,3000: wall 2 and wall 5 now run across the plan below the building, the WORKSHOP tag is below them, and the rest of the design is where it was");
    await t.undoButton.click(); await page.waitForTimeout(700);
    ok("one Undo gives back the design as it was", withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    // Scale. (Undo clears the selection, so it is made again.)
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    await t.openPanel();
    await t.fill("About the point", "0,0");
    await t.fill("Scale by factor", "1.5");
    await t.press("Scale" + ELL);
    await t.preview.getByRole("button", { name: "Scale", exact: true }).click(); await page.waitForTimeout(700);
    const scaled = await storedProject(page), door = (p) => p.openings.find((o) => o.tag === "D02");
    ok("a scale by 1.5 about 0,0 put wall 5 at 9000,0 to 9000,9000 and the WORKSHOP tag at 11250,4500", nearPoint(wall(scaled, "Wall 5").a, [9000, 0]) && nearPoint(wall(scaled, "Wall 5").b, [9000, 9000]) && nearPoint(scaled.roomTags.find((r) => r.id === id.WORKSHOP).point, [11250, 4500]), JSON.stringify([wall(scaled, "Wall 5").a, wall(scaled, "Wall 5").b]));
    ok("the door keeps its size and its place along the wall in proportion: offset 3000 of 6000 became 4500 of 9000, width still 870", door(scaled).offset === 4500 && door(scaled).width === door(before).width && door(scaled).height === door(before).height, JSON.stringify(door(scaled)));
    ok("the wall's build-up is as it was: thickness is not scaled", JSON.stringify(wall(scaled, "Wall 5").layers) === JSON.stringify(wall(before, "Wall 5").layers));
    await t.undoButton.click(); await page.waitForTimeout(700);
    ok("Undo gives it back", withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    // A scale the design refuses.
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    await t.openPanel();
    await t.fill("About the point", "0,0");
    await t.fill("Scale by factor", "0.1");
    await t.press("Scale" + ELL);
    const refusal = await t.preview.innerText();
    ok("a scale by 0.1 would leave the door outside its 600 mm wall, so the design's own words refuse it and Apply is disabled", /Opening must fit within its host wall\./.test(refusal) && (await t.preview.getByRole("button", { name: "Scale", exact: true }).isDisabled()), refusal);
    await t.showPreview();
    await shot(page, vp.name, "05-scale-refused.png", "the inspector with Scale by 0.1 typed: the preview shows the design's refusal, Opening must fit within its host wall, and its Scale button is greyed out");
    ok("nothing was saved by the refused scale", withoutRevisions(await storedProject(page)) === withoutRevisions(before));
  },

  async copy({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    await t.click([7500, 0]);
    ok("a click on wall 1 selects wall 1 alone", same(await t.selectedIds(), [id["Wall 1"]]), JSON.stringify(await t.selectedIds()));
    const before = await storedProject(page);
    ok("the Move, rotate, scale or copy panel is in the inspector", await t.openPanel());
    await t.choose("Copy as", "row");
    await t.fill("Number of copies", "3");
    await t.fill("Step between copies", "0,7000");
    await t.press("Copy" + ELL);
    const labels = await t.previewLabels();
    ok("the preview lists nine new objects: three walls, the three windows they carry and the three dimensions", (await t.preview.getAttribute("data-count")) === "9" && JSON.stringify(labels) === JSON.stringify(["Dimension of Wall 6, offset -650", "Dimension of Wall 7, offset -650", "Dimension of Wall 8, offset -650", "W02", "W03", "W04", "Wall 6", "Wall 7", "Wall 8"]), JSON.stringify(labels));
    ok("each is listed as added, and nothing has changed yet", (await t.preview.locator("li").allInnerTexts()).every((text) => /added/.test(text)) && withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    await t.showPreview();
    await shot(page, vp.name, "06-copy-preview.png", "the inspector with a row of 3 copies stepping 0,7000 typed and the preview listing nine added objects: Wall 6, 7 and 8, the windows W02, W03 and W04, and three dimensions, with Copy and Cancel");
    await t.preview.getByRole("button", { name: "Copy", exact: true }).click(); await page.waitForTimeout(800);
    const after = await storedProject(page);
    ok("Copy added three walls, three windows and three dimensions", after.walls.length === 8 && after.openings.length === 6 && after.dimensions.length === 7, `${after.walls.length} walls, ${after.openings.length} openings, ${after.dimensions.length} dimensions`);
    const copies = after.walls.slice(5);
    ok("the copies stand 7000, 14000 and 21000 mm further along Y, as long as the original", copies.every((w, i) => nearPoint(w.a, [0, 7000 * (i + 1)]) && nearPoint(w.b, [9000, 7000 * (i + 1)])) && JSON.stringify(copies.map((w) => w.name)) === JSON.stringify(["Wall 6", "Wall 7", "Wall 8"]), JSON.stringify(copies.map((w) => [w.name, w.a, w.b])));
    ok("their windows have the next free tags and the original's size and place", JSON.stringify(after.openings.slice(3).map((o) => [o.tag, o.offset, o.width])) === JSON.stringify([["W02", 3000, 2400], ["W03", 3000, 2400], ["W04", 3000, 2400]]), JSON.stringify(after.openings.slice(3)));
    ok("every id is new, and the original wall, window and dimension are untouched", new Set([...after.walls, ...after.openings, ...after.dimensions].map((e) => e.id)).size === after.walls.length + after.openings.length + after.dimensions.length && JSON.stringify(after.walls.slice(0, 5)) === JSON.stringify(before.walls.slice(0, 5).map((w, i) => ({ ...w, revision: after.walls[i].revision }))));
    ok("the copies have their own layers (new layer ids)", copies.every((w) => w.layers.every((l) => !before.walls[0].layers.some((o) => o.id === l.id))));
    ok("the three copies are now the selection", same(await t.selectedIds(), copies.map((w) => w.id)) && (await t.status()) === "Selected: 3 walls", `${await t.status()}`);
    await t.showPlan();
    await shot(page, vp.name, "07-copy-applied.png", "the plan after the row of copies: wall 1 with its window and dimension where it was, and three more copies of it in a column below the building, the copies in the selection colour");
    ok("Undo names the change", /^Undo: /.test((await t.undoButton.getAttribute("aria-label")) ?? ""), String(await t.undoButton.getAttribute("aria-label")));
    await t.undoButton.click(); await page.waitForTimeout(700);
    ok("one Undo removes all nine objects: the design equals the one before the copy", withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    // Copies round a point.
    await t.click([7500, 0]);
    await t.openPanel();
    await t.choose("Copy as", "round");
    await t.fill("About the point", "0,0");
    await t.fill("Number of copies", "3");
    await t.fill("Angle between copies", "90");
    await t.press("Copy" + ELL);
    await t.preview.getByRole("button", { name: "Copy", exact: true }).click(); await page.waitForTimeout(800);
    const round = (await storedProject(page)).walls.slice(5);
    ok("three copies turned a quarter more each about 0,0: wall 1 (0,0 to 9000,0) became 0,0 to 0,9000, then 0,0 to -9000,0, then 0,0 to 0,-9000", round.length === 3 && nearPoint(round[0].b, [0, 9000]) && nearPoint(round[1].b, [-9000, 0]) && nearPoint(round[2].b, [0, -9000]) && round.every((w) => nearPoint(w.a, [0, 0])), JSON.stringify(round.map((w) => [w.a, w.b])));
    await t.undoButton.click(); await page.waitForTimeout(700);
    ok("and Undo removes them", withoutRevisions(await storedProject(page)) === withoutRevisions(before));
  },

  async hosted({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    // Select the door D02 alone, from the Design objects list.
    const tree = page.locator(".arch-design-tree > summary");
    await tree.scrollIntoViewIfNeeded(); await tree.click(); await page.waitForTimeout(300);
    const row = page.locator(`.arch-design-tree button[data-id="${id.D02}"]`);
    await row.scrollIntoViewIfNeeded(); await row.click(); await page.waitForTimeout(400);
    ok("the door D02 is the only thing selected", same(await t.selectedIds(), [id.D02]), JSON.stringify(await t.selectedIds()));
    const before = await storedProject(page);
    ok("the Move, rotate, scale or copy panel is in the inspector", await t.openPanel());
    await t.fill("Move by", "100,0");
    await t.press("Move" + ELL);
    const text = await t.preview.innerText();
    ok("moving a door on its own is refused in words, and the note names the door and its wall", /Nothing selected can be changed on its own\./.test(text) && /D02 moves with its wall, Wall 5, which is not selected, so it stays where it is\./.test(text), text);
    ok("Apply is disabled and nothing was saved", (await t.preview.getByRole("button", { name: "Move", exact: true }).isDisabled()) && withoutRevisions(await storedProject(page)) === withoutRevisions(before));
    await t.showPreview();
    await shot(page, vp.name, "08-door-alone-refused.png", "the inspector with only the door D02 selected and Move by 100,0 asked for: the preview says nothing selected can be changed on its own and that D02 moves with its wall, Wall 5, which is not selected, with Move greyed out");
    await t.preview.getByRole("button", { name: "Cancel" }).click(); await page.waitForTimeout(200);
    // The door with its wall comes along.
    await t.drag(RIGHT_HALF.a, RIGHT_HALF.b);
    await t.openPanel();
    await t.fill("Move by", "100,0");
    await t.press("Move" + ELL);
    const together = await t.preview.innerText();
    ok("with its wall selected the same move has no note about the door and lists the walls and the tag", !/D02/.test(together) && same(await t.previewIds(), [id["Wall 2"], id["Wall 5"], id.WORKSHOP]), together);
    await t.preview.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(700);
    const after = await storedProject(page);
    ok("wall 5 moved 100 mm and the door is still on it, unchanged", nearPoint(after.walls.find((w) => w.id === id["Wall 5"]).a, [6100, 0]) && JSON.stringify({ ...after.openings.find((o) => o.id === id.D02), revision: 0 }) === JSON.stringify({ ...before.openings.find((o) => o.id === id.D02), revision: 0 }));
  },

  async length({ page, t, ok, vp }) {
    await t.start();
    const id = await t.ids();
    await t.click([6000, 1500]);
    ok("a click on the inner wall selects wall 5 alone", same(await t.selectedIds(), [id["Wall 5"]]), JSON.stringify(await t.selectedIds()));
    ok("the Move, rotate, scale or copy panel is in the inspector", await t.openPanel());
    await t.fill("About the point", "1000,1000");
    await t.fill("Rotate by degrees", "30");
    await t.press("Rotate" + ELL);
    await t.preview.getByRole("button", { name: "Rotate", exact: true }).click(); await page.waitForTimeout(700);
    const wall = (await storedProject(page)).walls.find((w) => w.id === id["Wall 5"]);
    const length = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
    ok("wall 5 is now turned 30 degrees about 1000,1000: its ends are not on a whole number and its length is still 6000 to a millionth", !Number.isInteger(wall.a[0]) && near(length, 6000, 1e-5), JSON.stringify([wall.a, wall.b, length]));
    const field = page.getByRole("spinbutton", { name: "Wall length mm", exact: true }); // DERIVED 2026-11-07: the Parameters panel (C-11) has a second input with this label (a text box), so the inspector's number field is picked by its role
    await field.scrollIntoViewIfNeeded();
    ok("the Wall length field reads 6000, not 6000 followed by a string of digits", (await field.inputValue()) === "6000", await field.inputValue());
    await shot(page, vp.name, "09-wall-length-after-turn.png", "the inspector with wall 5 selected after a 30 degree turn: Start X and Start Y hold the turned end, and Wall length mm reads 6000");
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
  console.log((red ? "TRANSFORMS RED RUN " : "TRANSFORMS GREEN RUN ") + evidence.result);
}
