import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demonstration, validateProject, distance, revise, type ArchitectProject } from "./model.ts";
import { designQuantities, stairFootprint } from "./geometry.ts";
import { previewDelete, previewDraft } from "./batchEdit.ts";
import { defaultLayer, placeOnCurrentLayer, withoutHidden } from "./drawingLayers.ts";
import { describeSelection, designObjects, idsOfKind, selectInRect } from "./selection.ts";
import { shownMm } from "./displayNumbers.ts";
import { primitives } from "./drawing.ts";

// ---- C-08: move, rotate, scale and copy (transforms.ts), and the length the inspector shows --------------------------------------------------------------------------------------- -----------------------------------------------------------------------------------------------------------------------

import {
  checkCopyPlan,
  copySelection,
  describeCopy,
  describeTransform,
  levelsOfSelection,
  selectionCentre,
  transformSelection,
  type TransformResult,
} from "./transforms.ts";

/** The demonstration design with a reference line, a circle, a curve and a free dimension picked on the ends of the first wall (not attached to it). */
function c08Design(): ArchitectProject {
  const p = demonstration("job-c08"), level = p.levels[0].id;
  p.lines.push({ id: "c08-line", revision: 1, levelId: level, a: [1000, 1000], b: [3000, 1000] });
  p.circles.push({ id: "c08-circle", revision: 1, levelId: level, center: [2000, 4000], radius: 500 });
  p.arcs.push({ id: "c08-arc", revision: 1, levelId: level, center: [7000, 4000], radius: 800, startAngle: 0, endAngle: Math.PI / 2, clockwise: false });
  p.freeDimensions = [{ id: "c08-free", revision: 1, levelId: level, a: [0, 0], b: [9000, 0], offset: 650 }];
  return validateProject(p);
}
const within = (actual: number, expected: number, message: string, tolerance = 1e-5) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} is not ${expected}`);

function stairDesign(): ArchitectProject {
  const p = c08Design();
  p.levels.push({ id: "upper", name: "Upper", elevation: 3000, height: 2700 });
  p.stairs = [{
    id: "flight", name: "Stair 1", revision: 3, levelId: p.levels[0].id, toLevelId: "upper",
    origin: [1000, 2000], width: 1000, length: 4000, layout: "straight", riseMm: 3000,
    riserCount: 17, goingMm: 250, cutUpperSlab: true, lifecycle: { status: "existing", reference: "Synthetic plan" },
  }];
  return validateProject(p);
}

test("stairs appear in the design list, level selection and marquees and can be deleted in a batch", () => {
  const p = stairDesign(), level = p.levels[0].id;
  assert.deepEqual(designObjects(p).find(row => row.id === "flight"), { id: "flight", kind: "stair", label: "Stair 1" });
  assert.equal(describeSelection(p, ["flight"]), "1 stair");
  assert.deepEqual(idsOfKind(p, "stair", level), ["flight"]);
  assert.deepEqual(idsOfKind(p, "stair", "upper"), []);
  const whole = { x0: 950, y0: 1950, x1: 5050, y1: 3050 }, edge = { ...whole, x1: 1020 };
  assert.ok(selectInRect(p, level, whole, "window").includes("flight"));
  assert.ok(!selectInRect(p, level, edge, "window").includes("flight"));
  assert.ok(selectInRect(p, level, edge, "crossing").includes("flight"));
  const deleted = previewDelete(p, ["flight", "c08-line"]);
  assert.equal(deleted.refusal, null);
  assert.equal(deleted.draft.stairs?.length, 0);
  assert.deepEqual(deleted.items.map(item => item.id).sort(), ["c08-line", "flight"]);
});

test("stairs turn about the plan footprint centre or a typed pivot, then move without changing their heading or rise", () => {
  const p = stairDesign(), before = structuredClone(p), ids = ["flight"];
  const centre = selectionCentre(p, ids);
  assert.deepEqual(centre, [3000, 2500]);
  const turned = transformSelection(p, ids, { kind: "rotate", about: centre!, degrees: 90 });
  assert.equal(turned.refusal, null);
  assert.deepEqual(selectionCentre(turned.draft, ids), centre);
  assert.deepEqual(turned.draft.stairs![0], { ...p.stairs![0], origin: [3500, 500], angleDeg: 90 });
  assert.deepEqual(previewDraft(p, turned.draft).items.map(item => item.id), ids);
  const rotated = revise(p, turned.draft);
  assert.equal(rotated.stairs![0].revision, 4);
  const moved = transformSelection(rotated, ids, { kind: "move", dx: -750, dy: 200 });
  assert.equal(moved.refusal, null);
  assert.deepEqual(moved.draft.stairs![0], { ...rotated.stairs![0], origin: [2750, 700] });
  const pivoted = transformSelection(moved.draft, ids, { kind: "rotate", about: [100, 50], degrees: -180 });
  assert.deepEqual(pivoted.draft.stairs![0], { ...rotated.stairs![0], origin: [-2550, -600], angleDeg: 270 });
  const scaled = transformSelection(p, ids, { kind: "scale", about: [0, 0], factor: 2 });
  assert.deepEqual(scaled.draft.stairs![0], { ...p.stairs![0], origin: [2000, 4000] });
  assert.match(scaled.notes.join(" "), /keeps its run, width and rise/);
  assert.deepEqual(p, before);
});

test("rotated stair copies track their full footprints and a copy to another level never cuts its own floor", () => {
  const p = stairDesign(), original = p.stairs![0];
  original.angleDeg = 350;
  original.layout = "U";
  const ids = [original.id], target = copySelection(p, ids, { kind: "around", about: [50, 100], copies: 1, degrees: 90 });
  assert.equal(target.refusal, null);
  const copy = target.draft.stairs![1];
  assert.deepEqual(target.created, [copy.id]);
  assert.notEqual(copy.id, original.id);
  assert.notEqual(copy.name, original.name);
  assert.equal(copy.revision, 1);
  assert.equal(copy.lifecycle, undefined);
  assert.equal(copy.angleDeg, 80);
  const sourcePoints = stairFootprint(original);
  stairFootprint(copy).forEach(([x, y], i) => {
    within(x, 50 - (sourcePoints[i][1] - 100), "rotated footprint x");
    within(y, 100 + (sourcePoints[i][0] - 50), "rotated footprint y");
  });
  assert.deepEqual(levelsOfSelection(p, new Set(ids)), [p.levels[0].id]);
  const upstairs = copySelection(p, ids, { kind: "level", toLevelId: "upper", dx: 0, dy: 0 });
  assert.equal(upstairs.refusal, null);
  const top = validateProject(upstairs.draft).stairs![1];
  assert.equal(top.levelId, "upper");
  assert.equal(top.toLevelId, undefined);
  assert.equal(top.cutUpperSlab, false);
  p.levels.push({ id: "third", name: "Third", elevation: 6000, height: 2700 });
  const connected = copySelection(p, ids, { kind: "level", toLevelId: "upper", dx: 250, dy: -500 });
  const middle = validateProject(connected.draft).stairs![1];
  assert.equal(middle.toLevelId, "third");
  assert.equal(middle.cutUpperSlab, true);
  assert.deepEqual(middle.origin, [1250, 1500]);
  assert.equal(middle.angleDeg, 350);
  assert.equal(original.toLevelId, "upper");
});

test("stairs follow the current layer and respect hidden and locked layer edits", () => {
  const draft = stairDesign(), level = draft.levels[0].id;
  draft.drawingLayers = [defaultLayer(), { id: "access", name: "Access", visible: true, locked: false }];
  const p = placeOnCurrentLayer({ ...draft, stairs: [] }, draft, "access");
  assert.equal(p.stairs![0].layerId, "access");
  p.drawingLayers![1].visible = false;
  assert.deepEqual(idsOfKind(p, "stair", level), []);
  assert.deepEqual(withoutHidden(p).stairs, []);
  assert.ok(!selectInRect(p, level, { x0: 0, y0: 0, x1: 6100, y1: 4000 }, "window").includes("flight"));
  p.drawingLayers![1].visible = true;
  p.drawingLayers![1].locked = true;
  const move = transformSelection(p, ["flight"], { kind: "move", dx: 100, dy: 0 });
  assert.match(previewDraft(p, move.draft).refusal ?? "", /Stair 1.*locked layer.*Access/);
  assert.match(previewDelete(p, ["flight"]).refusal ?? "", /Stair 1.*locked layer.*Access/);
});

test("C-08: a move shifts what is selected by exactly the amount typed, keeps every id, leaves the doors, windows and dimensions a wall hosts with their wall, and does not touch the design given", () => {
  const p = c08Design(), before = structuredClone(p);
  const result = transformSelection(p, [p.walls[0].id, "c08-line", "c08-circle", "c08-arc", p.roomTags[0].id, p.slabs[0].id, "section"], { kind: "move", dx: 500, dy: -250 });
  assert.equal(result.refusal, null);
  assert.deepEqual(p, before, "the design given is not changed");
  const q = validateProject(result.draft);
  assert.deepEqual([q.walls[0].a, q.walls[0].b], [[500, -250], [9500, -250]]);
  assert.deepEqual(q.walls.map((w) => w.id), p.walls.map((w) => w.id), "every wall keeps its id");
  assert.deepEqual(q.walls.slice(1), p.walls.slice(1), "the walls that were not selected are as they were");
  assert.deepEqual([q.lines[0].a, q.lines[0].b], [[1500, 750], [3500, 750]]);
  assert.deepEqual(q.circles[0], { ...p.circles[0], center: [2500, 3750] });
  assert.deepEqual(q.arcs[0], { ...p.arcs[0], center: [7500, 3750] }, "a move does not turn a curve");
  assert.deepEqual(q.roomTags[0].point, [3500, 2750]);
  assert.deepEqual(q.slabs[0].points, p.slabs[0].points.map(([x, y]) => [x + 500, y - 250]));
  assert.deepEqual(q.section, { a: [500, 1550], b: [9500, 1550] });
  assert.deepEqual(q.openings, p.openings, "the window the wall hosts is stored against the wall, so it comes with it untouched");
  assert.deepEqual(q.dimensions, p.dimensions, "and so is the dimension the wall hosts");
  assert.deepEqual(result.notes, ["Free dimension from 0, 0 to 9000, 0 is not attached to Wall 1 and stays where it is.", "The closed rooms on Ground change: 2 before, 0 after."], "what to tell: a free dimension that was picked on the wall's ends is fixed numbers, and moving the top wall alone opens both rooms");
  assert.deepEqual(q.freeDimensions, p.freeDimensions);
});

test("C-08: a grid line moves only across itself, scales its position about the base point, and turns only by a half turn", () => {
  const p = c08Design(), grids = p.grids.map((g) => g.id);
  const at = (r: TransformResult) => r.draft.grids.map((g) => `${g.label}=${g.position}`);
  assert.deepEqual(at(transformSelection(p, grids, { kind: "move", dx: 300, dy: 700 })), ["A=300", "B=9300", "1=700", "2=6700"], "a line across X moves by the X step, a line across Y by the Y step");
  assert.deepEqual(at(transformSelection(p, grids, { kind: "scale", about: [1000, 1000], factor: 2 })), ["A=-1000", "B=17000", "1=-1000", "2=11000"]);
  assert.deepEqual(at(transformSelection(p, grids, { kind: "rotate", about: [4500, 3000], degrees: 180 })), ["A=9000", "B=0", "1=6000", "2=0"], "a half turn about the middle of the plan swaps the sides");
  const quarter = transformSelection(p, grids, { kind: "rotate", about: [0, 0], degrees: 90 });
  assert.deepEqual(at(quarter), ["A=0", "B=9000", "1=0", "2=6000"], "a grid line stays square to the sheet, so a quarter turn leaves it where it is");
  assert.equal(quarter.notes.filter((n) => /stays square to the sheet/.test(n)).length, 4, "and says so for each");
});

test("C-08: a turn about a point is exact for quarter turns and right for any other angle: lengths kept, direction turned by the angle, curves turned with their angles, hosted openings left on their walls", () => {
  const p = c08Design();
  const quarter = transformSelection(p, [p.walls[0].id, p.walls[1].id], { kind: "rotate", about: [0, 0], degrees: 90 }).draft;
  assert.deepEqual([quarter.walls[0].a, quarter.walls[0].b], [[0, 0], [0, 9000]], "9000 along X turned a quarter about the origin is exactly 9000 along Y");
  assert.deepEqual([quarter.walls[1].a, quarter.walls[1].b], [[0, 9000], [-6000, 9000]]);
  assert.deepEqual(quarter.openings, p.openings, "the doors and windows stay on their walls: nothing about them is a position");
  const degrees = 30, about: [number, number] = [1000, 1000];
  const turned = transformSelection(p, [p.walls[4].id, "c08-arc", "c08-line"], { kind: "rotate", about, degrees }).draft;
  const was = p.walls[4], now = turned.walls[4], radians = (degrees * Math.PI) / 180;
  within(distance(now.a, now.b), distance(was.a, was.b), "the wall's length");
  within(Math.atan2(now.b[1] - now.a[1], now.b[0] - now.a[0]) - Math.atan2(was.b[1] - was.a[1], was.b[0] - was.a[0]), radians, "the wall's direction turns by the angle", 1e-8);
  within(now.a[0], 1000 + 5000 * Math.cos(radians) + 1000 * Math.sin(radians), "the wall's start, x");
  within(now.a[1], 1000 + 5000 * Math.sin(radians) - 1000 * Math.cos(radians), "the wall's start, y");
  const arc = turned.arcs[0];
  within(arc.startAngle, p.arcs[0].startAngle + radians, "the curve's start angle turns with it", 1e-12);
  within(arc.endAngle, p.arcs[0].endAngle + radians, "and its end angle", 1e-12);
  assert.equal(arc.radius, 800);
  within(distance(arc.center, about), distance(p.arcs[0].center, about), "the curve's centre stays as far from the point it turns about");
  assert.equal(turned.walls[0].a[0], 0, "a wall that was not selected is where it was");
});

test("C-08: scaling changes where things are, not what they are: positions and curve radii scale, openings keep their size and their place along the wall in proportion, wall thickness stays, and a wall too short for its opening is refused", () => {
  const p = c08Design();
  const draft = transformSelection(p, [p.walls[4].id, "c08-circle", "c08-arc", "c08-line"], { kind: "scale", about: [0, 0], factor: 1.5 }).draft;
  assert.deepEqual([draft.walls[4].a, draft.walls[4].b], [[9000, 0], [9000, 9000]]);
  assert.deepEqual(draft.walls[4].layers, p.walls[4].layers, "wall thickness is not scaled");
  const door = draft.openings.find((o) => o.tag === "D02")!, was = p.openings.find((o) => o.tag === "D02")!;
  assert.deepEqual([door.offset, door.width, door.height, door.sill], [4500, was.width, was.height, was.sill], "the door keeps its place along the wall in proportion (3000 of 6000 becomes 4500 of 9000) and its size");
  assert.deepEqual(draft.circles[0], { ...p.circles[0], center: [3000, 6000], radius: 750 });
  assert.deepEqual(draft.arcs[0], { ...p.arcs[0], center: [10500, 6000], radius: 1200 });
  assert.deepEqual([draft.lines[0].a, draft.lines[0].b], [[1500, 1500], [4500, 1500]]);
  assert.doesNotThrow(() => validateProject(draft));
  const tooShort = previewDraft(p, transformSelection(p, [p.walls[0].id], { kind: "scale", about: [0, 0], factor: 0.2 }).draft);
  assert.match(tooShort.refusal ?? "", /does not fit within host wall.*exceeds wall length/i, "a 9000 mm wall scaled to 1800 mm cannot hold a 2400 mm window");
});

test("C-08: a door, a window or a hosted dimension selected without its wall stays where it is and is named, and a selection of nothing else is refused in words", () => {
  const p = c08Design(), door = p.openings.find((o) => o.tag === "D01")!, dimension = p.dimensions[0];
  const alone = transformSelection(p, [door.id], { kind: "move", dx: 100, dy: 0 });
  assert.match(alone.refusal ?? "", /^Nothing selected can be changed on its own\./);
  assert.ok(alone.notes.some((n) => /^D01 moves with its wall, Wall 3, which is not selected, so it stays where it is\.$/.test(n)), alone.notes.join(" | "));
  const mixed = transformSelection(p, [door.id, dimension.id, p.walls[4].id], { kind: "move", dx: 100, dy: 0 });
  assert.equal(mixed.refusal, null);
  assert.equal(mixed.draft.walls[4].a[0], 6100);
  assert.deepEqual(mixed.draft.openings, p.openings);
  assert.equal(mixed.notes.length, 3, "the door and the dimension are each named, and the rooms that change: " + mixed.notes.join(" | "));
  assert.deepEqual(mixed.notes.filter((n) => /moves with its wall/.test(n)).map((n) => n.split(" moves")[0]).sort(), ["D01", "Dimension of Wall 1, offset -650"], "the door is named by its tag, the dimension by whose it is and where it stands");
  const withItsWall = transformSelection(p, [door.id, p.walls[2].id], { kind: "move", dx: 100, dy: 0 });
  assert.ok(!withItsWall.notes.some((n) => /D01/.test(n)), "a door selected with its wall needs no note: it comes with the wall: " + withItsWall.notes.join(" | "));
  assert.deepEqual(withItsWall.draft.walls[2].a, [9100, 6000]);
});

test("C-08: a request that is not a request is refused in words: nothing typed, a factor of 0 or less, a turn or a move of nothing, nothing selected, a step of nothing, too many copies", () => {
  const p = c08Design(), one = [p.walls[0].id];
  const move = (dx: number, dy: number) => transformSelection(p, one, { kind: "move", dx, dy }).refusal ?? "";
  assert.match(move(0, 0), /changes nothing/);
  assert.match(move(Number.NaN, 1), /two numbers/);
  assert.match(move(2e6, 0), /1,000,000/);
  assert.match(transformSelection(p, one, { kind: "scale", about: [0, 0], factor: 0 }).refusal ?? "", /greater than 0/);
  assert.match(transformSelection(p, one, { kind: "scale", about: [0, 0], factor: -2 }).refusal ?? "", /greater than 0/);
  assert.match(transformSelection(p, one, { kind: "scale", about: [0, 0], factor: 1 }).refusal ?? "", /changes nothing/);
  assert.match(transformSelection(p, one, { kind: "scale", about: [0, 0], factor: 5000 }).refusal ?? "", /at most 1000/);
  assert.match(transformSelection(p, one, { kind: "rotate", about: [0, 0], degrees: 360 }).refusal ?? "", /changes nothing/);
  assert.match(transformSelection(p, one, { kind: "rotate", about: [0, 0], degrees: Number.NaN }).refusal ?? "", /angle in degrees/);
  assert.match(transformSelection(p, [], { kind: "move", dx: 5, dy: 0 }).refusal ?? "", /Select something first/);
  assert.match(transformSelection(p, ["no-such-id"], { kind: "move", dx: 5, dy: 0 }).refusal ?? "", /Select something first/);
  const plan = (over: Record<string, unknown>) => checkCopyPlan({ kind: "line", dx: 10, dy: 0, copies: 1, ...over } as never) ?? "";
  assert.match(plan({ dx: 0, dy: 0 }), /on top of the original/);
  assert.match(plan({ copies: 101 }), /1 to 100/);
  assert.match(plan({ copies: 1.5 }), /whole number/);
  assert.match(plan({ copies: 0 }), /whole number/);
  const grid = (columns: number, rows: number, dx = 10, dy = 10) => checkCopyPlan({ kind: "grid", dx, dy, columns, rows }) ?? "";
  assert.match(grid(1, 1), /no copies/);
  assert.match(grid(11, 10), /most at a time/);
  assert.match(grid(3, 1, 0, 10), /on top of each other/);
  assert.match(grid(1, 3, 10, 0), /on top of each other/);
  assert.equal(grid(3, 2), "");
  assert.match(checkCopyPlan({ kind: "around", about: [0, 0], copies: 3, degrees: 360 }) ?? "", /on top of the original/);
  assert.equal(copySelection(p, one, { kind: "line", dx: 0, dy: 0, copies: 1 }).refusal, plan({ dx: 0, dy: 0 }), "a copy refuses with the same words");
});

test("C-08: a copy is new objects: new ids, the next free name and tag, the doors, windows and dimensions of a copied wall come with it, new layer ids, no existing or demolished status, and the original is untouched", () => {
  const p = c08Design();
  p.walls[0].lifecycle = { status: "existing", reference: "Survey 1" };
  const before = structuredClone(p), result = copySelection(p, [p.walls[0].id], { kind: "line", dx: 0, dy: 7000, copies: 1 });
  assert.equal(result.refusal, null);
  assert.deepEqual(p, before, "the design given is not changed");
  const q = validateProject(result.draft), copy = q.walls[5];
  assert.deepEqual([q.walls.length, q.openings.length, q.dimensions.length], [6, 4, 5], "one wall, its window and its dimension are added");
  assert.deepEqual(result.created, [copy.id], "the copy that corresponds to the wall selected");
  assert.ok(!p.walls.some((w) => w.id === copy.id), "a new id");
  assert.equal(copy.name, "Wall 6", "the next free name");
  assert.deepEqual([copy.a, copy.b], [[0, 7000], [9000, 7000]]);
  assert.equal(copy.revision, 1);
  assert.equal(copy.lifecycle, undefined, "a copy is new work, not another existing wall");
  assert.match(result.notes.join(" "), /Copies start unassigned/);
  assert.deepEqual(copy.layers.map((l) => [l.name, l.thickness]), p.walls[0].layers.map((l) => [l.name, l.thickness]), "the same build-up");
  assert.ok(copy.layers.every((l, i) => l.id !== p.walls[0].layers[i].id), "with new layer ids");
  const window = q.openings.find((o) => o.wallId === copy.id)!;
  assert.deepEqual([window.tag, window.offset, window.width], ["W02", 3000, 2400], "the window comes with the wall, with the next free tag");
  assert.ok(!p.openings.some((o) => o.id === window.id));
  assert.equal(q.dimensions.filter((d) => d.wallId === copy.id).length, 1, "and so does the dimension the wall hosts");
  assert.deepEqual(q.walls.slice(0, 5), p.walls, "the originals are as they were");
  assert.deepEqual(q.openings.slice(0, 3), p.openings);
  assert.deepEqual(previewDraft(p, result.draft).items.map((i) => i.effect + ":" + i.kind).sort(), ["added:dimension", "added:opening", "added:wall"]);
});

test("C-08: a row of copies, a rectangular array and copies round a point place every copy exactly and number the names and tags on", () => {
  const p = c08Design();
  const row = copySelection(p, [p.walls[0].id], { kind: "line", dx: 0, dy: 7000, copies: 3 });
  const q = validateProject(row.draft);
  assert.deepEqual(q.walls.slice(5).map((w) => [w.name, w.a[1]]), [["Wall 6", 7000], ["Wall 7", 14000], ["Wall 8", 21000]]);
  assert.deepEqual(q.openings.slice(3).map((o) => o.tag), ["W02", "W03", "W04"]);
  assert.equal(row.created.length, 3);
  assert.equal(new Set([...q.walls, ...q.openings, ...q.dimensions].map((e) => e.id)).size, q.walls.length + q.openings.length + q.dimensions.length, "every id is different");
  const grid = copySelection(p, ["c08-circle"], { kind: "grid", dx: 1000, dy: 2000, columns: 3, rows: 2 });
  assert.deepEqual(grid.draft.circles.slice(1).map((c) => c.center), [[3000, 4000], [4000, 4000], [2000, 6000], [3000, 6000], [4000, 6000]], "the original is the first corner; the five others follow, across and then down");
  assert.deepEqual(grid.draft.circles.slice(1).map((c) => c.radius), [500, 500, 500, 500, 500]);
  const around = copySelection(p, ["c08-line", "c08-arc"], { kind: "around", about: [0, 0], copies: 3, degrees: 90 });
  assert.deepEqual(around.draft.lines.slice(1).map((l) => [l.a, l.b]), [[[-1000, 1000], [-1000, 3000]], [[-1000, -1000], [-3000, -1000]], [[1000, -1000], [1000, -3000]]], "each copy is the line turned a quarter more");
  const curves = around.draft.arcs.slice(1);
  assert.deepEqual(curves.map((a) => a.center), [[-4000, 7000], [-7000, -4000], [4000, -7000]], "a curve's centre turns about the point");
  curves.forEach((a, i) => within(a.startAngle, (Math.PI / 2) * (i + 1), "and its start angle turns with it", 1e-12));
  curves.forEach((a, i) => within(a.endAngle, Math.PI / 2 + (Math.PI / 2) * (i + 1), "and its end angle", 1e-12));
});

test("C-08: grid lines are copied across or by a half turn only and take the next free label, a section line is not copied, and a window or a hosted dimension selected without its wall is not copied", () => {
  const p = c08Design();
  const across = copySelection(p, [p.grids[0].id, p.grids[2].id], { kind: "line", dx: 1500, dy: 800, copies: 1 });
  assert.deepEqual(across.draft.grids.slice(4).map((g) => [g.label, g.axis, g.position]), [["C", "x", 1500], ["3", "y", 800]], "the copy of A is C (B is taken) and the copy of 1 is 3 (2 is taken); each moves across itself only");
  assert.equal(across.refusal, null);
  const turned = copySelection(p, [p.grids[0].id], { kind: "around", about: [0, 0], copies: 1, degrees: 90 });
  assert.match(turned.refusal ?? "", /^Nothing selected could be copied: .*stays square to the sheet/, "a grid line is not copied by a quarter turn");
  const section = copySelection(p, [p.walls[4].id, "section"], { kind: "line", dx: 0, dy: 100, copies: 1 });
  assert.deepEqual(section.notes, ["The section line was not copied: a design has one."]);
  assert.equal(validateProject(section.draft).walls.length, 6);
  const door = p.openings.find((o) => o.tag === "D01")!, dimension = p.dimensions[0];
  const hosted = copySelection(p, [door.id, dimension.id, p.walls[4].id], { kind: "line", dx: 0, dy: 100, copies: 1 });
  assert.equal(hosted.draft.walls.length, 6, "only the wall that was selected is copied");
  assert.equal(hosted.draft.openings.length, 4, "with the door it hosts (D02), not the door that was selected without its wall");
  assert.equal(hosted.draft.dimensions.length, 4, "and without the dimension that was selected without its wall");
  assert.equal(hosted.notes.length, 2, hosted.notes.join(" | "));
  assert.match(hosted.notes.join(" "), /D01 is copied with its wall, Wall 3, which is not selected, so it was not copied\./);
});

test("C-08: a dimension that follows an element is moved only with it, and a copy of one follows the copy of the element when both are copied and otherwise keeps fixed points", () => {
  const p = c08Design();
  type Followed = { id: string; a: [number, number]; b: [number, number]; aRef?: unknown; bRef?: unknown };
  const free = p.freeDimensions![0] as unknown as Followed;
  free.aRef = { id: p.walls[0].id, end: "a" };
  free.bRef = { id: p.walls[0].id, end: "b" };
  const alone = transformSelection(p, [free.id], { kind: "move", dx: 100, dy: 0 });
  assert.match(alone.refusal ?? "", /^Nothing selected can be changed on its own\./);
  assert.equal(alone.notes[0], "Free dimension from 0, 0 to 9000, 0 follows Wall 1, which is not selected, so it stays where it is. Select that too, or stop the dimension following it.", "the sentence names the dimension by where it is, as the rows of the same card do");
  const together = transformSelection(p, [free.id, p.walls[0].id], { kind: "move", dx: 100, dy: 0 });
  assert.equal(together.refusal, null);
  assert.deepEqual([together.draft.freeDimensions![0].a, together.draft.freeDimensions![0].b], [[100, 0], [9100, 0]], "moved with its wall, so it stays on the wall's ends");
  assert.ok(!together.notes.some((n) => /not attached/.test(n)), "an attached dimension is not 'loose': " + together.notes.join(" | "));
  const both = copySelection(p, [free.id, p.walls[0].id], { kind: "line", dx: 0, dy: 7000, copies: 1 });
  const copied = both.draft.freeDimensions![1] as unknown as Followed;
  assert.deepEqual(copied.aRef, { id: both.draft.walls[5].id, end: "a" }, "the copy follows the copy of the wall");
  assert.deepEqual([copied.a, copied.b], [[0, 7000], [9000, 7000]]);
  assert.deepEqual(both.draft.freeDimensions![0], p.freeDimensions![0], "the original still follows the original wall");
  const only = copySelection(p, [free.id], { kind: "line", dx: 0, dy: 7000, copies: 1 });
  const kept = only.draft.freeDimensions![1] as unknown as Followed;
  assert.ok(!("aRef" in kept) && !("bRef" in kept), "copied without its wall, it has no references");
  assert.deepEqual([kept.a, kept.b], [[0, 7000], [9000, 7000]]);
  assert.deepEqual(only.notes.filter((n) => /fixed points/.test(n)), ["Free dimension from 0, 0 to 9000, 0 was copied as fixed points, because the element it follows was not copied."], "the sentence names the dimension that was copied as fixed points by where it is");
});

test("C-08: a note about a free dimension names it by where it is, so two free dimensions that follow different walls are told apart both in the refusal to move one alone and in the copy that leaves its wall behind", () => {
  const p = c08Design();
  type Followed = { id: string; a: [number, number]; b: [number, number]; aRef?: unknown; bRef?: unknown };
  const [wall1, wall2] = p.walls;
  const first = p.freeDimensions![0] as unknown as Followed;
  first.aRef = { id: wall1.id, end: "a" };
  first.bRef = { id: wall1.id, end: "b" };
  const second = { id: "c08-free-2", revision: 1, levelId: p.levels[0].id, a: [...wall2.a], b: [...wall2.b], offset: 400, aRef: { id: wall2.id, end: "a" }, bRef: { id: wall2.id, end: "b" } };
  p.freeDimensions!.push(second as unknown as NonNullable<ArchitectProject["freeDimensions"]>[number]);
  const refused = transformSelection(p, [first.id, second.id], { kind: "move", dx: 100, dy: 0 });
  assert.match(refused.refusal ?? "", /^Nothing selected can be changed on its own\./);
  assert.deepEqual(refused.notes, [
    "Free dimension from 0, 0 to 9000, 0 follows Wall 1, which is not selected, so it stays where it is. Select that too, or stop the dimension following it.",
    "Free dimension from 9000, 0 to 9000, 6000 follows Wall 2, which is not selected, so it stays where it is. Select that too, or stop the dimension following it.",
  ], "each of the two is named, and they are not the same words");
  const copied = copySelection(p, [first.id, second.id], { kind: "line", dx: 0, dy: 7000, copies: 1 });
  assert.equal(copied.refusal, null);
  assert.deepEqual(copied.notes.filter((n) => /fixed points/.test(n)), [
    "Free dimension from 0, 0 to 9000, 0 was copied as fixed points, because the element it follows was not copied.",
    "Free dimension from 9000, 0 to 9000, 6000 was copied as fixed points, because the element it follows was not copied.",
  ], "the card says it once for each dimension that lost the wall it followed, not once for both");
  assert.equal(copied.draft.freeDimensions!.length, 4, "both were copied");
});

// ---- C-08, the follow-ups of 2026-11-08: every name on a Transform card is the object's name by where it is ----------------------------------------------------------------------
type FreeDim = NonNullable<ArchitectProject["freeDimensions"]>[number];
const freeDim = (extra: Record<string, unknown>) => ({ revision: 1, offset: 650, ...extra }) as unknown as FreeDim;

test("C-08: the note that says a free dimension is not attached names the dimension, and the element it was picked on, by where each is", () => {
  const p = c08Design(), level = p.levels[0].id, wall1 = p.walls[0];
  // A second dimension picked on the start of Wall 1 and on a point of its own, attached to nothing: two dimensions on one wall used to give two identical sentences.
  p.freeDimensions!.push(freeDim({ id: "c08-loose-b", levelId: level, a: [0, 0], b: [0, -3000] }));
  const wall = transformSelection(p, [wall1.id], { kind: "move", dx: 100, dy: 0 });
  assert.deepEqual(wall.notes.filter((n) => /not attached/.test(n)), [
    "Free dimension from 0, 0 to 9000, 0 is not attached to Wall 1 and stays where it is.",
    "Free dimension from 0, 0 to 0, -3000 is not attached to Wall 1 and stays where it is.",
  ], "each dimension is named by where it is");
  // One picked on the centre of the circle, one on the end of the reference line: a circle and a line carry only their kind in a label of their own.
  p.freeDimensions!.push(freeDim({ id: "c08-loose-circle", levelId: level, a: [2000, 4000], b: [5000, 4000] }), freeDim({ id: "c08-loose-line", levelId: level, a: [1000, 1000], b: [1000, 3000] }));
  const circle = transformSelection(p, ["c08-circle"], { kind: "move", dx: 100, dy: 0 });
  assert.deepEqual(circle.notes.filter((n) => /not attached/.test(n)), ["Free dimension from 2000, 4000 to 5000, 4000 is not attached to Reference circle at 2000, 4000, radius 500 and stays where it is."], "the circle is named by where it is and how big");
  const line = transformSelection(p, ["c08-line"], { kind: "move", dx: 100, dy: 0 });
  assert.deepEqual(line.notes.filter((n) => /not attached/.test(n)), ["Free dimension from 1000, 1000 to 1000, 3000 is not attached to Reference line from 1000, 1000 to 3000, 1000 and stays where it is."], "the line is named by its two ends");
});

test("C-08: the element a free dimension follows is named by where it is when the dimension is selected without it", () => {
  const p = c08Design(), level = p.levels[0].id;
  p.freeDimensions!.push(
    freeDim({ id: "c08-on-circle", levelId: level, a: [2000, 4000], b: [7000, 4000], aRef: { id: "c08-circle", end: "center" }, bRef: { id: "c08-arc", end: "center" } }),
    freeDim({ id: "c08-on-line", levelId: level, a: [3000, 1000], b: [3000, 2500], aRef: { id: "c08-line", end: "b" } }),
  );
  const circle = transformSelection(p, ["c08-on-circle"], { kind: "move", dx: 100, dy: 0 });
  assert.equal(circle.notes[0], "Free dimension from 2000, 4000 to 7000, 4000 follows Reference circle at 2000, 4000, radius 500, which is not selected, so it stays where it is. Select that too, or stop the dimension following it.", "the circle it follows is named by where it is and how big");
  const line = transformSelection(p, ["c08-on-line"], { kind: "move", dx: 100, dy: 0 });
  assert.equal(line.notes[0], "Free dimension from 3000, 1000 to 3000, 2500 follows Reference line from 1000, 1000 to 3000, 1000, which is not selected, so it stays where it is. Select that too, or stop the dimension following it.", "the line it follows is named by its two ends");
  // With the circle selected as well the dimension goes with it, and nothing is said about either.
  const both = transformSelection(p, ["c08-on-circle", "c08-circle", "c08-arc"], { kind: "move", dx: 100, dy: 0 });
  assert.equal(both.refusal, null);
  assert.ok(!both.notes.some((n) => /follows/.test(n)), both.notes.join(" | "));
});

test("C-08: a hosted dimension selected without its wall is named by whose it is and where it stands, so two on one wall are told apart, in a move and in a copy", () => {
  const p = c08Design(), wall1 = p.walls[0];
  p.dimensions.push({ id: "c08-hosted-b", revision: 1, wallId: wall1.id, offset: 900 } as ArchitectProject["dimensions"][number]);
  const ids = [p.dimensions[0].id, "c08-hosted-b"];
  const moved = transformSelection(p, ids, { kind: "move", dx: 100, dy: 0 });
  assert.deepEqual(moved.notes, [
    "Dimension of Wall 1, offset -650 moves with its wall, Wall 1, which is not selected, so it stays where it is.",
    "Dimension of Wall 1, offset 900 moves with its wall, Wall 1, which is not selected, so it stays where it is.",
  ], "they were two identical sentences");
  const copied = copySelection(p, ids, { kind: "line", dx: 0, dy: 7000, copies: 1 });
  assert.deepEqual(copied.notes.filter((n) => /is copied with its wall/.test(n)), [
    "Dimension of Wall 1, offset -650 is copied with its wall, Wall 1, which is not selected, so it was not copied.",
    "Dimension of Wall 1, offset 900 is copied with its wall, Wall 1, which is not selected, so it was not copied.",
  ]);
});

test("C-08: one convention, every object a Transform card names goes through placedLabel, so a new sentence cannot name an object by its kind only by mistake", () => {
  const source = readFileSync(new URL("./transforms.ts", import.meta.url), "utf8");
  assert.ok(!/entityLabel\(/.test(source), "transforms.ts has a call that names an object by its kind only");
  assert.match(source, /import \{ placedLabel \} from "\.\/affectedNames\.ts"/);
  assert.ok(!/\bentityLabel\b/.test(source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")), "and it does not import entityLabel either");
});

test("C-08: the centre of a selection is the centre of the box round it, the words of a preview say what is done, and moving and moving back (or turning and turning back) returns the design to what it was", () => {
  const p = c08Design();
  assert.deepEqual(selectionCentre(p, [p.walls[0].id]), [4500, 0]);
  assert.deepEqual(selectionCentre(p, [p.walls[0].id, p.walls[2].id]), [4500, 3000]);
  assert.deepEqual(selectionCentre(p, ["c08-circle"]), [2000, 4000], "a circle counts by its radius");
  assert.equal(selectionCentre(p, [p.grids[0].id]), null, "a grid line has no position of its own to turn about");
  assert.equal(describeTransform("3 walls", { kind: "move", dx: 500, dy: -250 }), "Move 3 walls by 500, -250 mm");
  assert.equal(describeTransform("a wall", { kind: "rotate", about: [0, 0], degrees: 37.5 }), "Rotate a wall by 37.5 degrees about 0, 0");
  assert.equal(describeTransform("2 lines", { kind: "scale", about: [10, 20], factor: 1.5 }), "Scale 2 lines by 1.5 about 10, 20");
  assert.equal(describeCopy("a wall", { kind: "line", dx: 0, dy: 7000, copies: 1 }), "Copy a wall 1 time, 0, 7000 mm apart");
  assert.equal(describeCopy("a wall", { kind: "grid", dx: 1000, dy: 2000, columns: 3, rows: 2 }), "Copy a wall into 3 columns by 2 rows, 1000 by 2000 mm apart");
  assert.equal(describeCopy("a wall", { kind: "around", about: [0, 0], copies: 3, degrees: 90 }), "Copy a wall 3 times round 0, 0, 90 degrees apart");
  const ids = [p.walls[1].id, "c08-line", "c08-circle", "c08-arc", p.slabs[0].id];
  const there = transformSelection(p, ids, { kind: "move", dx: 123.456, dy: -78.9 }).draft;
  const back = transformSelection(there, ids, { kind: "move", dx: -123.456, dy: 78.9 }).draft;
  assert.deepEqual(back, p, "a move and its opposite give back the design, ids and all");
  const spun = transformSelection(p, ids, { kind: "rotate", about: [1234, 567], degrees: 37 }).draft;
  const unspun = transformSelection(spun, ids, { kind: "rotate", about: [1234, 567], degrees: -37 }).draft;
  assert.deepEqual(unspun.walls.map((w) => w.id), p.walls.map((w) => w.id));
  p.walls.forEach((w, i) => { within(unspun.walls[i].a[0], w.a[0], "a wall start x after a turn and its opposite"); within(unspun.walls[i].b[1], w.b[1], "a wall end y after a turn and its opposite"); });
  within(unspun.arcs[0].center[0], p.arcs[0].center[0], "a curve's centre after a turn and its opposite");
  within(unspun.arcs[0].startAngle, p.arcs[0].startAngle, "and its start angle", 1e-12);
});

test("C-08: the takeoff rows keep their ids when the design is moved, turned or scaled, a move keeps every quantity, a scale changes the quantity by the scale, and a copy adds rows of its own", () => {
  const p = c08Design();
  const rowsOf = (design: ArchitectProject) => designQuantities(design).rows.map((row) => [row.id, Math.round(row.areaM2 * 1e6) / 1e6, row.materialVolumeM3 === null ? null : Math.round(row.materialVolumeM3 * 1e6) / 1e6]);
  const base = rowsOf(p), everything = [...p.walls.map((w) => w.id), p.slabs[0].id, p.roofs[0].id];
  const notWallRow = (r: (string | number | null)[]) => !String(r[0]).includes("/") || String(r[0]).endsWith("/fascia") || String(r[0]).endsWith("/gutter"); // a wall layer's row is keyed wallId/layerId; the slab, the roof and its trims are not
  const material = p.walls.reduce((n, w) => n + w.layers.filter((l) => l.kind !== "void").length, 0);
  assert.ok(base.length >= material + p.slabs.length + p.roofs.length, "the demonstration has a row for every wall layer that holds material, the slab and the roof: " + base.length);
  assert.deepEqual(rowsOf(transformSelection(p, everything, { kind: "move", dx: 1234.5, dy: -678.9 }).draft), base, "moving everything (the roof too: the roof trims the wall tops) keeps every row, id and quantity");
  const turned = rowsOf(transformSelection(p, everything, { kind: "rotate", about: [4500, 3000], degrees: 90 }).draft);
  assert.deepEqual(turned.map((r) => r[0]), base.map((r) => r[0]), "a turn keeps every row's id, so a price or a takeoff line bound to it stays bound");
  assert.deepEqual(turned.filter(notWallRow), base.filter(notWallRow), "and the slab and roof quantities are the same (the wall quantities are not quite: where two walls meet, the overlap goes to the wall that comes first in plan order, which a turn can change; that is how the design already counts)");
  const scaled = rowsOf(transformSelection(p, [p.slabs[0].id], { kind: "scale", about: [0, 0], factor: 2 }).draft);
  assert.deepEqual(scaled.map((r) => r[0]), base.map((r) => r[0]), "scaling keeps the ids");
  const slabBefore = base.find((r) => r[0] === p.slabs[0].id)!, slabAfter = scaled.find((r) => r[0] === p.slabs[0].id)!;
  within(slabAfter[1] as number, (slabBefore[1] as number) * 4, "and a slab scaled by 2 has four times the area", 1e-5);
  const copied = copySelection(p, [p.walls[0].id], { kind: "line", dx: 0, dy: 7000, copies: 1 }).draft;
  const afterCopy = rowsOf(copied);
  assert.ok(base.every((row) => JSON.stringify(afterCopy.find((r) => r[0] === row[0])) === JSON.stringify(row)), "the original rows are untouched by a copy");
  assert.equal(afterCopy.length, base.length + p.walls[0].layers.filter((l) => l.kind !== "void").length, "and the copy adds a row for each of its layers that holds material");
  assert.ok(afterCopy.filter((r) => !base.some((b) => b[0] === r[0])).length === afterCopy.length - base.length, "each with an id of its own");
});

test("the inspector shows a worked-out length to a thousandth of a millimetre: 4676.225999999999 reads 4676.226, whole lengths stay whole, and a turned wall of 6000 reads 6000", () => {
  assert.equal(shownMm(4676.225999999999), 4676.226);
  assert.equal(shownMm(9000), 9000);
  assert.equal(shownMm(0.0004), 0);
  assert.equal(shownMm(-12.3456), -12.346);
  const p = c08Design(), turned = transformSelection(p, [p.walls[4].id], { kind: "rotate", about: [1000, 1000], degrees: 30 }).draft.walls[4];
  assert.equal(shownMm(distance(turned.a, turned.b)), 6000, "the arithmetic of a 30 degree turn leaves noise beyond the sixth decimal; the screen must not show it");
});

test("C-08: the preview says where each end of a moved object was and where it will be, and the notes say when the closed rooms change and stay quiet when they do not", () => {
  const p = c08Design();
  const preview = previewDraft(p, transformSelection(p, [p.walls[4].id, "c08-circle", p.roomTags[1].id], { kind: "move", dx: 500, dy: 250 }).draft);
  const detail = (label: string) => preview.items.find((i) => i.label === label)?.detail;
  assert.equal(detail("Wall 5"), "a 6000, 0 → 6500, 250, b 6000, 6000 → 6500, 6250");
  assert.equal(detail("Reference circle"), "center 2000, 4000 → 2500, 4250");
  assert.equal(detail("WORKSHOP"), "point 7500, 3000 → 8000, 3250");
  const notes = (ids: string[], t: Parameters<typeof transformSelection>[2]) => transformSelection(p, ids, t).notes.filter((n) => /closed rooms/.test(n));
  assert.deepEqual(notes([p.walls[1].id], { kind: "move", dx: 500, dy: 0 }), ["The closed rooms on Ground change: 2 before, 1 after."], "moving the east wall alone opens the WORKSHOP");
  assert.deepEqual(notes([p.walls[4].id], { kind: "move", dx: 500, dy: 0 }), ["The areas of the closed rooms on Ground change."], "moving the inner wall keeps both rooms closed but changes their areas");
  assert.deepEqual(notes(p.walls.map((w) => w.id), { kind: "move", dx: 500, dy: 250 }), [], "moving every wall together changes no room");
  assert.deepEqual(notes(p.walls.map((w) => w.id), { kind: "rotate", about: [4500, 3000], degrees: 30 }), [], "nor does turning them all");
  assert.deepEqual(notes(p.walls.map((w) => w.id), { kind: "scale", about: [0, 0], factor: 1.5 }), ["The areas of the closed rooms on Ground change."], "scaling them all changes the areas");
  assert.deepEqual(notes(["c08-line"], { kind: "move", dx: 10, dy: 10 }), [], "moving a line touches no room");
  const turned = transformSelection(p, p.walls.map((w) => w.id), { kind: "rotate", about: [4500, 3000], degrees: 30 }).notes;
  assert.ok(turned.includes("3 doors and windows hosted by the walls turn with them."), turned.join(" | "));
  const one = transformSelection(p, [p.walls[4].id], { kind: "rotate", about: [4500, 3000], degrees: 30 }).notes;
  assert.ok(one.includes("1 door or window hosted by the walls turns with them."), one.join(" | "));
  const scaledOne = transformSelection(p, [p.walls[4].id], { kind: "scale", about: [0, 0], factor: 1.2 }).notes;
  assert.ok(scaledOne.includes("1 door or window hosted by the walls keeps its size and its place along the wall in proportion."), scaledOne.join(" | "));
});

// ---- C-08 with C-12 part 1: a dimension that follows an element goes with it --------------------------------------------------------------------------------------------------------------

/** The demonstration with a free dimension whose ends follow the two ends of wall 1. */
function withFollowing(): ArchitectProject {
  const p = demonstration("job-c12-c08"), wall = p.walls[0];
  return validateProject({ ...p, freeDimensions: [{ id: "c12-follow", revision: 1, levelId: p.levels[0].id, a: [0, 0], b: [9000, 0], offset: 650, aRef: { id: wall.id, end: "a" }, bRef: { id: wall.id, end: "b" } }] });
}
const readingOf = (p: ArchitectProject) => primitives(p, p.levels[0].id, "plan").find((item) => item.kind === "text" && item.id === "c12-follow")?.text;

test("C-08 with C-12: a dimension that follows a wall's ends goes with the wall when it is moved, turned or scaled, and the preview lists it as changed and does not call it loose", () => {
  const p = withFollowing(), wall = p.walls[0];
  const moved = transformSelection(p, [wall.id], { kind: "move", dx: 0, dy: 500 });
  assert.equal(moved.refusal, null);
  const q = validateProject(moved.draft);
  assert.deepEqual([q.freeDimensions![0].a, q.freeDimensions![0].b], [[0, 500], [9000, 500]], "the dimension's points are the wall's new ends");
  assert.equal(readingOf(q), "9000");
  assert.ok(!moved.notes.some((note) => /not attached/.test(note)), "an attached dimension is not loose: " + moved.notes.join(" | "));
  const items = previewDraft(p, moved.draft).items;
  assert.ok(items.some((item) => item.id === "c12-follow" && item.effect === "changed"), "the preview lists the dimension as changed: " + items.map((item) => item.label).join(", "));
  const turned = validateProject(transformSelection(p, [wall.id], { kind: "rotate", about: [0, 0], degrees: 90 }).draft);
  assert.deepEqual([turned.freeDimensions![0].a, turned.freeDimensions![0].b], [[0, 0], [0, 9000]], "a quarter turn of the wall turns the dimension's ends with it");
  const scaled = validateProject(transformSelection(p, [wall.id], { kind: "scale", about: [0, 0], factor: 1.5 }).draft);
  assert.deepEqual([scaled.freeDimensions![0].a, scaled.freeDimensions![0].b], [[0, 0], [13500, 0]]);
  assert.equal(readingOf(scaled), "13500", "and a scale by 1.5 gives the dimension the new length");
});

test("C-08 with C-12: a dimension that follows a wall is not moved on its own, moves with the wall when both are selected, and a copy of both follows the copy of the wall", () => {
  const p = withFollowing(), wall = p.walls[0];
  const alone = transformSelection(p, ["c12-follow"], { kind: "move", dx: 0, dy: 500 });
  assert.match(alone.refusal ?? "", /^Nothing selected can be changed on its own\./);
  assert.match(alone.notes.join(" "), /Free dimension from 0, 0 to 9000, 0 follows Wall 1, which is not selected/);
  const both = transformSelection(p, ["c12-follow", wall.id], { kind: "move", dx: 0, dy: 500 });
  assert.equal(both.refusal, null);
  assert.deepEqual(validateProject(both.draft).freeDimensions![0].a, [0, 500]);
  const copied = copySelection(p, ["c12-follow", wall.id], { kind: "line", dx: 0, dy: 7000, copies: 1 });
  assert.equal(copied.refusal, null);
  const q = validateProject(copied.draft);
  const copyWall = q.walls.find((w) => copied.created.includes(w.id))!, copy = q.freeDimensions!.find((d) => d.id !== "c12-follow")!;
  assert.deepEqual(copy.aRef, { id: copyWall.id, end: "a" }, "the copy of the dimension follows the copy of the wall");
  assert.deepEqual([copy.a, copy.b], [[0, 7000], [9000, 7000]]);
  assert.deepEqual(q.freeDimensions!.find((d) => d.id === "c12-follow")!.aRef, { id: wall.id, end: "a" }, "and the original still follows the original");
  const dimensionOnly = validateProject(copySelection(p, ["c12-follow"], { kind: "line", dx: 0, dy: 7000, copies: 1 }).draft);
  const fixed = dimensionOnly.freeDimensions!.find((d) => d.id !== "c12-follow")!;
  assert.ok(!("aRef" in fixed) && !("bRef" in fixed), "a copy of the dimension without its wall has fixed points");
  assert.deepEqual([fixed.a, fixed.b], [[0, 7000], [9000, 7000]]);
});
