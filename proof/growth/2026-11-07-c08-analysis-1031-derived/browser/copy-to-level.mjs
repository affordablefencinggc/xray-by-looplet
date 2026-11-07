// C-08 copy to another level, browser journey. One scenario in its own browser context from the loaded demonstration design, real pointer and keyboard events:
//   copyToLevel  with one level the copy mode "One copy on another level" refuses in words and changes nothing; a level is added with the + Level button; the whole of Ground is selected with a window;
//                the panel offers Level 1 by default and marks Ground as where the selection is; the preview lists the added objects and nothing has changed; Copy puts one copy of every object on Level 1
//                (new ids, the next free names and tags, new layer ids, the doors and windows in the copies of their walls, the originals untouched) and one Undo gives the design back; a second copy
//                to the same level is not merged into the first (the preview says the copies lie exactly on objects already there; two walls then stand on each other with different ids and names);
//                a third copy shifted by 1000,500 lands that far away; Level 1 draws the copies and Ground does not; the design's backup holds the levels
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node copy-to-level.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node copy-to-level.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, downloadOf, press, storedProject } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "copy-to-level.red.json" : "copy-to-level.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "transforms.ts", A + "TransformPanel.tsx", A + "ArchitectWorkspace.tsx"];
const BREAKS = [
  { file: A + "transforms.ts", from: 'if (toLevel && "levelId" in copy) (copy as { levelId: string }).levelId = toLevel; return copy; };', to: "return copy; };", what: "a copy is not put on the level asked for" },
  { file: A + "TransformPanel.tsx", from: "plan: { kind: \"level\", toLevelId: targetLevel, dx, dy } }; }", to: "plan: { kind: \"level\", toLevelId: project.levels[0]!.id, dx, dy } }; }", what: "the panel always asks for the first level" },
  { file: A + "TransformPanel.tsx", from: "(project.levels.find((l) => !onLevels.includes(l.id)) ?? project.levels[0]!).id", to: "project.levels[0]!.id", what: "the panel does not offer a level the selection is not on" },
  { file: A + "TransformPanel.tsx", from: "levelShift.trim() ? parseStep(levelShift) : [0, 0]", to: "[0, 0]", what: "the shift on the new level is ignored" },
  { file: A + "transforms.ts", from: "They are separate objects, not merged: remove the ones you do not want before or after copying.", to: "", what: "the preview does not say the copies are not merged" },
  { file: A + "transforms.ts", from: "if (plan.dx === 0 && plan.dy === 0 && on.length > 0 && on.every((id) => id === level.id))", to: "if (false)", what: "a copy onto the level the objects are on, with no shift, is accepted" },
];

const evidence = makeEvidence({ schema: "xray.c08-copy-to-level.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const without = (project) => JSON.stringify(project, (key, value) => (key === "revision" ? undefined : value));
const near = (a, b) => Math.abs(a - b) < 1e-6;
const nearPoint = (p, q) => Array.isArray(p) && near(p[0], q[0]) && near(p[1], q[1]);
const WHOLE = { a: [-400, -400], b: [9400, 6400] }; // a window over the whole of the demonstration plan

/** Every id of every object in the design, to prove no two objects share one. */
const everyId = (d) => [...d.walls, ...d.openings, ...d.roomTags, ...d.dimensions, ...(d.slabs ?? []), ...(d.roofs ?? []), ...(d.lines ?? [])].map((e) => e.id);

function tools(page) {
  const plan = page.locator("svg.architect-plan");
  const t = {
    plan,
    screen: (mm) => plan.evaluate((svg, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, mm),
    async showPlan() { await plan.evaluate((svg) => svg.scrollIntoView({ block: "center" })); await page.waitForTimeout(400); },
    async drag(a, b) {
      await t.showPlan();
      const pa = await t.screen(a), pb = await t.screen(b);
      await page.mouse.move(pa.x, pa.y); await page.mouse.down();
      await page.mouse.move((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, { steps: 6 });
      await page.mouse.move(pb.x, pb.y, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(400);
    },
    selectedIds: () => page.locator('.arch-design-tree button[aria-pressed="true"]').evaluateAll((buttons) => buttons.map((b) => b.getAttribute("data-id"))),
    status: async () => (await page.getByTestId("selection-status").innerText().catch(() => "")).trim(),
    drawnIds: () => plan.evaluate((svg) => [...new Set([...svg.querySelectorAll("[data-entity-id]")].map((e) => e.getAttribute("data-entity-id")))]),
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
    async choose(label, value) { const box = page.getByLabel(label, { exact: true }); await box.scrollIntoViewIfNeeded(); await box.selectOption(value); await page.waitForTimeout(250); },
    preview: page.getByTestId("affected-items-preview"),
    async showPreview() { await page.getByTestId("affected-items-preview").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    undoButton: page.getByRole("button", { name: /^Undo:/ }),
    async copyToLevelAsk({ level, shift } = {}) {
      await t.openPanel();
      await t.choose("Copy as", "level");
      if (level !== undefined) await t.choose("Put the copy on level", level);
      if (shift !== undefined) await t.fill("Shift on the new level", shift);
      const button = page.getByRole("button", { name: "Copy…", exact: true });
      await button.scrollIntoViewIfNeeded(); await button.click(); await page.waitForTimeout(500);
    },
    async apply() { await t.preview.getByRole("button", { name: "Copy", exact: true }).click(); await page.waitForTimeout(900); },
    async selectGround() {
      await page.getByLabel("Design level").selectOption({ index: 0 }); await page.waitForTimeout(600);
      await t.drag(WHOLE.a, WHOLE.b);
    },
  };
  return t;
}

async function copyToLevel({ page, vp, check, keepFile }) {
  const t = tools(page);
  await openDesignWorkspace(page);
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
  await t.plan.waitFor();
  const start = await storedProject(page), ground = start.levels[0];
  const grid0 = { walls: start.walls.length, openings: start.openings.length, tags: start.roomTags.length, slabs: start.slabs.length, dims: start.dimensions.length };
  const carriers = grid0.walls + grid0.openings + grid0.tags + grid0.slabs; // what a window over the plan selects

  // 1. One level: the mode is offered, says what to do, and refuses.
  await t.drag(WHOLE.a, WHOLE.b);
  const picked = await t.selectedIds();
  check("a window over the plan selects every wall, opening, room tag and the slab of Ground", picked.length === carriers && [...start.walls, ...start.openings, ...start.roomTags, ...start.slabs].every((e) => picked.includes(e.id)), { picked: picked.length, wanted: carriers });
  check("the panel is in the inspector", await t.openPanel());
  // DERIVED 2026-11-07: the option reads "To another level" since wave 72 (the longer text was cut off in the select at 834 px; transformPanelLabels.test.ts asserts the new words)
  check("'Copy as' offers 'To another level'", (await page.getByLabel("Copy as", { exact: true }).locator("option", { hasText: "To another level" }).count()) === 1);
  await t.copyToLevelAsk();
  check("with one level the panel says to add a level first", /This design has one level\. Add a level/.test(await page.locator("details.arch-transform").innerText()));
  const refused = flat(await t.preview.innerText());
  check("the copy to the only level is refused in words: they are already on it and a copy with no shift would sit on top", new RegExp(`already on ${ground.name}`).test(refused) && /would sit on top of the original/.test(refused), refused.slice(0, 260));
  check("the Copy button is disabled, and the design is unchanged", (await t.preview.getByRole("button", { name: "Copy", exact: true }).isDisabled()) && without(await storedProject(page)) === without(start));
  await t.showPreview();
  await shot(page, vp.name, "01-one-level-refused.png", "the Move, rotate, scale or copy panel with 'One copy on another level' chosen on a design with one level: the note to add a level, and the preview refusing in words because the objects are already on Ground");
  await t.preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);

  // 2. Add a level; select Ground's objects; the preview.
  await press(page, page.getByRole("button", { name: "Level", exact: true }));
  await page.waitForTimeout(700);
  const two = await storedProject(page), upper = two.levels[1];
  check("the + Level button added a second level above Ground", two.levels.length === 2 && upper && upper.elevation > ground.elevation, two.levels.map((l) => [l.name, l.elevation]));
  await t.selectGround();
  const before = await storedProject(page);
  check("with Ground chosen again, the window over the plan selects its objects", (await t.selectedIds()).length === carriers);
  await t.openPanel();
  await t.choose("Copy as", "level");
  const chooser = page.getByLabel("Put the copy on level", { exact: true });
  check("the panel offers the new level by default, because the selection is not on it", (await chooser.inputValue()) === upper.id, await chooser.inputValue());
  check("and a line under it says the selection is on Ground (a follow-up moved this out of the option text, which a 156 px select cut off)", flat(await page.getByTestId("selection-level-note").innerText()) === `The selection is on ${ground.name}.`);
  await t.copyToLevelAsk();
  const text = flat(await t.preview.innerText());
  check("the preview's title names the copy and the level", new RegExp(`Copy .* to ${upper.name}`).test(text), text.slice(0, 200));
  check("every listed object is added, and nothing has changed yet", (await t.preview.locator("li").allInnerTexts()).every((x) => /added/.test(x)) && without(await storedProject(page)) === without(before));
  const listed = Number(await t.preview.getAttribute("data-count"));
  await t.showPreview();
  await shot(page, vp.name, "02-copy-preview.png", "the panel with 'One copy on another level' to Level 1 and the preview listing the added objects, each marked added, with Copy and Cancel; nothing has changed yet");

  // 3. Apply.
  await t.apply();
  const one = await storedProject(page);
  const copiedWalls = one.walls.slice(grid0.walls), copiedOpenings = one.openings.slice(grid0.openings);
  // DERIVED 2026-11-07: since wave 75 a roof goes with the walls it stands over (transformCarriedRoofs.ts), so a copy of the whole of Ground adds a copy of its roof too and the preview counts it: one more object than the 2026-10-31 sum
  const roofsAdded = (one.roofs ?? []).length - (start.roofs ?? []).length;
  check("Copy added one copy of every wall, opening, room tag and the slab, with the wall dimensions, AND one copy of the roof that stands over the walls, and the preview counted them all", one.walls.length === 2 * grid0.walls && one.openings.length === 2 * grid0.openings && one.roomTags.length === 2 * grid0.tags && one.slabs.length === 2 * grid0.slabs && one.dimensions.length === 2 * grid0.dims && roofsAdded === 1 && listed === carriers + grid0.dims + roofsAdded, { listed, walls: one.walls.length, openings: one.openings.length, tags: one.roomTags.length, slabs: one.slabs.length, dims: one.dimensions.length, roofsAdded });
  check("every copy is on Level 1 and every original is still on Ground", copiedWalls.every((w) => w.levelId === upper.id) && one.roomTags.slice(grid0.tags).every((r) => r.levelId === upper.id) && one.slabs.slice(grid0.slabs).every((s) => s.levelId === upper.id) && one.walls.slice(0, grid0.walls).every((w) => w.levelId === ground.id));
  check("the copies stand where the originals do (no shift)", copiedWalls.every((w, i) => nearPoint(w.a, start.walls[i].a) && nearPoint(w.b, start.walls[i].b)));
  const names = one.walls.map((w) => w.name), tags = one.openings.map((o) => o.tag);
  check("ids are all new and none is shared by two objects", new Set(everyId(one)).size === everyId(one).length);
  check("wall names and opening tags continue the numbering and are unique", new Set(names).size === names.length && new Set(tags).size === tags.length, { names, tags });
  check("the copies have their own layers (new layer ids)", copiedWalls.every((w) => w.layers.every((l) => !start.walls.some((o) => o.layers.some((x) => x.id === l.id)))) && new Set(one.walls.flatMap((w) => w.layers.map((l) => l.id))).size === one.walls.reduce((n, w) => n + w.layers.length, 0));
  check("each copied door and window stands in the copy of its wall", copiedOpenings.every((o, i) => o.wallId === copiedWalls[start.walls.findIndex((w) => w.id === start.openings[i].wallId)].id));
  check("the originals are untouched", without(one.walls.slice(0, grid0.walls)) === without(start.walls) && without(one.openings.slice(0, grid0.openings)) === without(start.openings));
  check("Undo names the change", /^Undo: /.test((await t.undoButton.getAttribute("aria-label")) ?? ""), String(await t.undoButton.getAttribute("aria-label")));
  await t.undoButton.click(); await page.waitForTimeout(800);
  check("one Undo removes every copy: the design equals the one before the copy", without(await storedProject(page)) === without(before));
  await t.selectGround();
  await t.copyToLevelAsk();
  await t.apply();
  const first = await storedProject(page);
  check("copying again after the Undo gives the same result", first.walls.length === 2 * grid0.walls && first.walls.slice(grid0.walls).every((w) => w.levelId === upper.id));

  // 4. A second copy to the same level is not merged into the first.
  await t.selectGround();
  await t.copyToLevelAsk();
  const merge = flat(await t.preview.innerText());
  check("copying to the level again says the copies lie exactly on objects already there and are not merged", /lie exactly on/.test(merge) && /already on Level 1/.test(merge) && /They are separate objects, not merged/.test(merge), merge.slice(0, 520));
  await t.showPreview();
  await shot(page, vp.name, "03-no-merge-preview.png", "the preview of a second copy to Level 1: it says the copied walls and the rest lie exactly on objects already on Level 1 and that they are separate objects, not merged");
  await t.apply();
  const second = await storedProject(page);
  const onUpper = second.walls.filter((w) => w.levelId === upper.id);
  check("the second copy added a third set of walls on Level 1: nothing was merged or replaced", second.walls.length === 3 * grid0.walls && onUpper.length === 2 * grid0.walls, { total: second.walls.length, onUpper: onUpper.length });
  check("two walls now stand on the same line with different ids and names", onUpper.some((w, i) => onUpper.some((o, j) => j > i && o.id !== w.id && o.name !== w.name && nearPoint(w.a, o.a) && nearPoint(w.b, o.b))));
  check("ids, wall names and opening tags are still all unique, and the first copy is untouched", new Set(everyId(second)).size === everyId(second).length && new Set(second.walls.map((w) => w.name)).size === second.walls.length && new Set(second.openings.map((o) => o.tag)).size === second.openings.length && without(second.walls.slice(0, 2 * grid0.walls)) === without(first.walls));

  // 5. A shift on the new level.
  await t.selectGround();
  await t.copyToLevelAsk({ shift: "1000,500" });
  const shifted = flat(await t.preview.innerText());
  check("the preview's title says the shift", /shifted 1000, 500 mm/.test(shifted), shifted.slice(0, 160));
  await t.apply();
  const third = await storedProject(page), moved = third.walls.slice(3 * grid0.walls);
  check("the third copy stands 1000 mm along X and 500 mm along Y from the originals, on Level 1", moved.length === grid0.walls && moved.every((w, i) => w.levelId === upper.id && nearPoint(w.a, [start.walls[i].a[0] + 1000, start.walls[i].a[1] + 500]) && nearPoint(w.b, [start.walls[i].b[0] + 1000, start.walls[i].b[1] + 500])));
  check("the earlier copies did not move", without(third.walls.slice(0, 3 * grid0.walls)) === without(second.walls));

  // 6. The plan of each level.
  await page.getByLabel("Design level").selectOption(upper.id); await page.waitForTimeout(900);
  const drawnUpper = await t.drawnIds();
  check("Level 1's plan draws all fifteen copied walls, and none of Ground's", third.walls.filter((w) => w.levelId === upper.id).every((w) => drawnUpper.includes(w.id)) && third.walls.filter((w) => w.levelId === ground.id).every((w) => !drawnUpper.includes(w.id)), { drawn: drawnUpper.length });
  await t.showPlan();
  await shot(page, vp.name, "04-level-1-plan.png", "Level 1's plan after three copies of Ground: the walls, doors and windows, the room tags and the dimensions are drawn on it");
  await page.getByLabel("Design level").selectOption({ index: 0 }); await page.waitForTimeout(900);
  const drawnGround = await t.drawnIds();
  check("Ground's plan draws its own walls and none of the copies", third.walls.filter((w) => w.levelId === ground.id).every((w) => drawnGround.includes(w.id)) && third.walls.filter((w) => w.levelId === upper.id).every((w) => !drawnGround.includes(w.id)));
  await t.showPlan();
  await shot(page, vp.name, "05-ground-plan.png", "Ground's plan after the copies: unchanged, with none of the Level 1 copies on it");

  // 7. The backup holds the levels.
  const file = await downloadOf(page, page.getByRole("button", { name: "Backup", exact: true }));
  keepFile("architect-design-backup.json", readFileSync(file.path), "the design backup after the three copies to Level 1");
  const backup = JSON.parse(file.text), perLevel = {};
  for (const w of backup.walls) perLevel[w.levelId] = (perLevel[w.levelId] ?? 0) + 1;
  check("the design's backup holds both levels and the walls on each: 5 on Ground, 15 on Level 1", backup.levels.length === 2 && perLevel[ground.id] === grid0.walls && perLevel[upper.id] === 3 * grid0.walls, perLevel);
}

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, text.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
};
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
const cases = red ? BREAKS.map((b) => ({ b })) : [{ b: null }];
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/copyToLevel${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "copyToLevel", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await copyToLevel({ page, vp, check, keepFile: (file, bytes, what) => keep(vp, file, bytes, what) }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
        await context.close();
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ b }) => evidence.checks.some((c) => c.run.includes(`(${b.what})`) && !c.ok))) throw new Error("a break was not caught"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
