import test from "node:test";
import assert from "node:assert/strict";
import { revise, type ArchitectProject, type Point } from "./model.ts";
import { copySelection, transformSelection, type Transform } from "./transforms.ts";
import { selectInRect, rectOf } from "./selection.ts";
import { previewDraft } from "./batchEdit.ts";
import { carriedRoofs, wallsUnderRoof } from "./transformCarriedRoofs.ts";
import { richDesign, richDesignLonelyRoof, richDesignRoofOnLayer, richDesignTwoBuildings, RICH_ROOF } from "./richDesign.fixture.ts";

/**
 * The roof goes with its walls (found by C-08 on a richer design: a window round a building took its walls, the roof was not in the selection, and the walls moved out from under it). The plan does not draw a
 * roof, so a rectangle cannot take one and the selection is untouched; the transform stage carries it: when move, rotate, scale or copy applies to a selection that holds EVERY wall standing under a roof, and at least
 * one, that roof goes too. A roof over several buildings goes only when all are selected; a roof with no wall under it stays; a roof on a hidden or locked layer stays, and the notes say so. Every test below
 * selects by a window on the plan, so the roof is never added by id; the arithmetic is written out here from the corners the design stores, not read from the transform's own helpers.
 */
const ABOUT: Point = [4500, 3000];
const near = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= 1e-6);
const goes = (t: Transform) => (pt: Point): Point => {
  if (t.kind === "move") return [pt[0] + t.dx, pt[1] + t.dy];
  if (t.kind === "scale") return [t.about[0] + (pt[0] - t.about[0]) * t.factor, t.about[1] + (pt[1] - t.about[1]) * t.factor];
  const c = Math.cos((t.degrees * Math.PI) / 180), s = Math.sin((t.degrees * Math.PI) / 180), dx = pt[0] - t.about[0], dy = pt[1] - t.about[1];
  return [t.about[0] + dx * c - dy * s, t.about[1] + dx * s + dy * c];
};
const WINDOW = rectOf([-1500, -3000], [10500, 8500]);
const takes = (p: ArchitectProject, rect = WINDOW) => selectInRect(p, p.levels[0].id, rect, "window");
const json = (v: unknown) => JSON.stringify(v);
const roofOf = (p: ArchitectProject, id = p.roofs[0].id) => p.roofs.find((r) => r.id === id)!;
const asideFrom = (r: object) => ({ ...r, points: 0, revision: 0 });
const MOVE: Transform = { kind: "move", dx: 1000, dy: 500 };

for (const [name, t] of [["move", MOVE], ["rotate", { kind: "rotate", about: ABOUT, degrees: 90 }], ["scale", { kind: "scale", about: ABOUT, factor: 2 }]] as [string, Transform][]) {
  test(`${name}: a window round the building carries its roof with its walls, listed in the preview and said in the notes, the original design untouched (Undo has it as it was)`, () => {
    const p = richDesign(), before = json(p), roof = roofOf(p), picked = takes(p), at = goes(t);
    assert.ok(!picked.includes(roof.id), "the window does not bring the roof: the plan does not draw one");
    const result = transformSelection(p, picked, t);
    assert.equal(result.refusal, null);
    const next = revise(p, result.draft);
    assert.equal(json(p), before, "the design that was transformed is not changed");
    assert.ok(roof.points.every((pt, i) => near(roofOf(next).points[i]!, at(pt))), "every roof corner is where the arithmetic puts it");
    assert.ok(p.walls.every((w) => near(next.walls.find((n) => n.id === w.id)!.a, at(w.a)) && near(next.walls.find((n) => n.id === w.id)!.b, at(w.b))), "as the walls' corners are, so the roof still sits on them");
    assert.equal(json(asideFrom(roofOf(next))), json(asideFrom(roof)), "nothing else of the roof changed: its id, name, eaves, edges, layer and lifecycle");
    assert.ok(result.notes.some((n) => /Main roof stands over the selected walls, so it moves with them/.test(n)), result.notes.join(" | "));
    const preview = previewDraft(p, result.draft, result.notes);
    assert.equal(preview.refusal, null);
    assert.ok(preview.items.some((i) => i.kind === "roof" && i.label === "Main roof" && i.effect === "changed"), "the roof is listed among the objects that would change");
  });
}

test("a roof that is also selected by id goes once: the result is the same as when the window alone brought the walls", () => {
  const p = richDesign(), picked = takes(p);
  const alone = transformSelection(p, picked, MOVE), both = transformSelection(p, [...picked, p.roofs[0].id], MOVE);
  assert.equal(json(both.draft), json(alone.draft));
  assert.ok(!both.notes.some((n) => /Main roof stands over/.test(n)), "a roof the person selected is not described as carried");
});

test("one roof over two buildings goes only when the selection holds every wall of both; round one building it stays for the other", () => {
  const p = richDesignTwoBuildings(), roof = roofOf(p);
  const first = takes(p, rectOf([-1500, -3000], [10500, 8500])), second = takes(p, rectOf([10500, -3000], [22500, 8500])), both = takes(p, rectOf([-1500, -3000], [22500, 8500]));
  assert.ok(RICH_ROOF.secondWalls.every((id) => second.includes(id)) && RICH_ROOF.secondWalls.every((id) => both.includes(id)) && !first.some((id) => RICH_ROOF.secondWalls.includes(id)), "the three windows take what they should");
  for (const [name, picked, goesToo] of [["the first building", first, false], ["the second building", second, false], ["both buildings", both, true]] as const) {
    const result = transformSelection(p, picked, MOVE), next = revise(p, result.draft);
    assert.equal(roof.points.every((pt, i) => near(roofOf(next).points[i]!, [pt[0] + 1000, pt[1] + 500])), goesToo, `${name}: the roof ${goesToo ? "goes" : "stays"}`);
    assert.equal(json(roofOf(next).points) === json(roof.points), !goesToo);
    assert.equal(result.notes.some((n) => /Main roof stands over the selected walls/.test(n)), goesToo);
  }
});

test("a selection that holds only some of the walls under the roof leaves it: the four outer walls without the partition", () => {
  const p = richDesign(), outer = p.walls.slice(0, 4).map((w) => w.id);
  const result = transformSelection(p, outer, MOVE), next = revise(p, result.draft);
  assert.equal(json(roofOf(next).points), json(roofOf(p).points), "the roof stays: the partition stands under it too and was not selected");
  assert.ok(!result.notes.some((n) => /Main roof/.test(n)));
});

test("a roof with no wall under it stays even when every wall of the design is selected, and the roof over the walls goes", () => {
  const p = richDesignLonelyRoof(), result = transformSelection(p, p.walls.map((w) => w.id), MOVE), next = revise(p, result.draft);
  assert.equal(json(roofOf(next, RICH_ROOF.lonelyRoof).points), json(roofOf(p, RICH_ROOF.lonelyRoof).points), "the lonely roof stays: it can only be chosen from the list");
  assert.ok(roofOf(p).points.every((pt, i) => near(roofOf(next).points[i]!, [pt[0] + 1000, pt[1] + 500])), "the roof over the walls goes");
});

test("a roof drawn a little inside the wall centrelines still stands over its walls (within each wall's own thickness)", () => {
  const p = richDesign();
  roofOf(p).points = [[100, 100], [8900, 100], [8900, 5900], [100, 5900]];
  const result = transformSelection(p, takes(p), MOVE), next = revise(p, result.draft);
  assert.ok(roofOf(p).points.every((pt, i) => near(roofOf(next).points[i]!, [pt[0] + 1000, pt[1] + 500])), "the roof goes with the walls");
  // The outer walls count as standing under it: leave one out (three outer walls and the partition) and the roof stays. Without this the partition alone, inside the roof, would carry it.
  const three = transformSelection(p, [p.walls[0].id, p.walls[1].id, p.walls[2].id, p.walls[4].id], MOVE);
  assert.equal(json(roofOf(revise(p, three.draft)).points), json(roofOf(p).points), "three outer walls and the partition do not carry a roof that also stands over the fourth");
});

test("a roof on a hidden layer stays, and a roof on a locked layer stays; the walls move and the notes name the layer", () => {
  for (const kind of ["hidden", "locked"] as const) {
    const p = richDesignRoofOnLayer(kind), result = transformSelection(p, takes(p), MOVE), next = revise(p, result.draft);
    assert.equal(json(roofOf(next).points), json(roofOf(p).points), `the ${kind} roof stays where it is`);
    assert.ok(p.walls.every((w) => near(next.walls.find((n) => n.id === w.id)!.a, [w.a[0] + 1000, w.a[1] + 500])), "the walls move");
    assert.ok(result.notes.some((n) => new RegExp(`Main roof stands over the selected walls but is on the ${kind} layer "Roofs", so it stays where it is`).test(n)), result.notes.join(" | "));
  }
});

test("a row copy of the building copies its roof with new ids and the next free name; the original roof is as it was; a copy of one building of two does not copy the roof", () => {
  const p = richDesign(), before = json(p), roof = roofOf(p), result = copySelection(p, takes(p), { kind: "line", dx: 0, dy: 12000, copies: 1 });
  assert.equal(result.refusal, null);
  const next = revise(p, result.draft);
  assert.equal(json(p), before);
  assert.equal(next.roofs.length, 2, "one roof added");
  assert.equal(json(roofOf(next)), json(roof), "the original roof is as it was");
  const copy = next.roofs.find((r) => r.id !== roof.id)!;
  assert.ok(result.created.includes(copy.id) && copy.name === "Main roof 2" && !copy.lifecycle, "a new id, the next free name, new work");
  assert.ok(roof.points.every((pt, i) => near(copy.points[i]!, [pt[0], pt[1] + 12000])), "12000 mm further on");
  assert.equal(copy.eaves, roof.eaves);
  assert.ok(result.notes.some((n) => /Main roof stands over the selected walls, so it is copied with them/.test(n)));
  const two = richDesignTwoBuildings(), oneWing = copySelection(two, takes(two, rectOf([-1500, -3000], [10500, 8500])), { kind: "line", dx: 0, dy: 12000, copies: 1 });
  assert.equal(revise(two, oneWing.draft).roofs.length, 1, "a copy of one wing leaves the roof that covers both where it is, and adds none");
});

test("wallsUnderRoof: walls on the roof's outline and inside it stand under it (the demonstration's five); a wall on another level, a wall far away, an unknown roof and a roof of fewer than three corners have none", () => {
  const p = richDesign(), roof = p.roofs[0];
  assert.deepEqual(wallsUnderRoof(p, roof.id), p.walls.map((w) => w.id), "four walls on the outline, one partition inside");
  assert.deepEqual(wallsUnderRoof(p, "no-such-roof"), []);
  const degenerate = richDesign();
  degenerate.roofs[0].points = [[0, 0], [9000, 0]] as Point[];
  assert.deepEqual(wallsUnderRoof(degenerate, degenerate.roofs[0].id), [], "two corners enclose nothing");
  const far = richDesign();
  far.roofs[0].points = [[30000, 12000], [34000, 12000], [34000, 15000], [30000, 15000]];
  assert.deepEqual(wallsUnderRoof(far, far.roofs[0].id), [], "a roof far from every wall has none under it");
  const upstairs = richDesign();
  upstairs.levels.push({ id: "00000000-0000-4000-8000-000000000f51", name: "Upper", elevation: 2700, height: 2700 });
  upstairs.roofs[0].levelId = "00000000-0000-4000-8000-000000000f51";
  assert.deepEqual(wallsUnderRoof(upstairs, upstairs.roofs[0].id), [], "the walls are on the ground level, the roof is on the upper one");
  const result = transformSelection(upstairs, upstairs.walls.map((w) => w.id), MOVE);
  assert.equal(json(roofOf(revise(upstairs, result.draft)).points), json(roofOf(upstairs).points), "walls of one level do not carry a roof of another");
});

test("carriedRoofs: a roof already going is left out; a roof is carried only when every wall under it is going; a hidden or locked roof is returned as staying with the name of its layer", () => {
  const p = richDesign(), all = new Set(p.walls.map((w) => w.id));
  assert.deepEqual(carriedRoofs(p, all), { carried: [p.roofs[0].id], stays: [] });
  assert.deepEqual(carriedRoofs(p, new Set([...all, p.roofs[0].id])), { carried: [], stays: [] }, "a roof that is going already is not carried again");
  assert.deepEqual(carriedRoofs(p, new Set(p.walls.slice(1).map((w) => w.id))), { carried: [], stays: [] }, "one wall short");
  assert.deepEqual(carriedRoofs(p, new Set()), { carried: [], stays: [] });
  for (const kind of ["hidden", "locked"] as const) {
    const q = richDesignRoofOnLayer(kind);
    assert.deepEqual(carriedRoofs(q, new Set(q.walls.map((w) => w.id))), { carried: [], stays: [{ id: q.roofs[0].id, why: kind, layer: "Roofs" }] });
  }
});
