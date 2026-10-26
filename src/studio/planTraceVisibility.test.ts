import assert from "node:assert/strict";
import test from "node:test";
import { toggleHiddenKind, traceKindLabel, traceKinds, visibleIdentities } from "./planTraceVisibility.ts";
import { DRAG_PX, firstVisible, movedLikeADrag, PICK_ASSIST_RADII, pickWithAssist, ringOffsets } from "./pickAssist.ts";

const parts = [
  { nodeId: "w1", type: "wall" }, { nodeId: "w2", type: "wall" }, { nodeId: "o1", type: "opening" }, { nodeId: "r1", type: "roof" },
];

test("the kinds present come in a stable order, walls then openings then roof, then anything else", () => {
  assert.deepEqual(traceKinds(["roof", "wall", "opening", "wall"]), ["wall", "opening", "roof"]);
  assert.deepEqual(traceKinds(["zeta", "roof", "alpha", "wall"]), ["wall", "roof", "alpha", "zeta"]);
  assert.deepEqual(traceKinds([]), []);
});

test("every kind has a plain label", () => {
  assert.equal(traceKindLabel("wall"), "Walls");
  assert.equal(traceKindLabel("opening"), "Openings");
  assert.equal(traceKindLabel("roof"), "Roof");
  assert.equal(traceKindLabel("window"), "Windows");
  assert.equal(traceKindLabel("trim"), "Under windows");
  assert.deepEqual(traceKinds(["roof", "trim", "window", "opening", "wall"]), ["wall", "opening", "window", "trim", "roof"]);
  assert.equal(traceKindLabel("stair"), "Stair");
});

test("toggling a kind adds it to the hidden set and a second toggle removes it, without changing the set it was given", () => {
  const none = new Set<string>();
  const roofHidden = toggleHiddenKind(none, "roof");
  assert.deepEqual([...roofHidden], ["roof"]);
  assert.equal(none.size, 0);
  assert.deepEqual([...toggleHiddenKind(roofHidden, "roof")], []);
  assert.deepEqual([...toggleHiddenKind(roofHidden, "wall")].sort(), ["roof", "wall"]);
});

test("hiding a kind leaves out exactly those objects, and still honours a list the caller gave", () => {
  assert.equal(visibleIdentities(parts, null, new Set()), null);
  assert.deepEqual([...visibleIdentities(parts, null, new Set(["roof"]))!].sort(), ["o1", "w1", "w2"]);
  assert.deepEqual([...visibleIdentities(parts, new Set(["w1", "r1"]), new Set(["roof"]))!], ["w1"]);
  assert.deepEqual([...visibleIdentities(parts, new Set(["w1", "r1"]), new Set())!].sort(), ["r1", "w1"]);
  assert.deepEqual([...visibleIdentities(parts, null, new Set(["wall", "opening", "roof"]))!], []);
});

// Picking helpers of the same plan-trace view (pickAssist.ts): hidden parts in the click's way, and a click that just misses.
// A box on screen: every offset whose click point lies inside it hits "box".
const boxAt = (left: number, top: number, right: number, bottom: number) => (dx: number, dy: number) => dx >= left && dx <= right && dy >= top && dy <= bottom ? "box" : null;

test("a click that hits something is left alone, even when another object is nearer a ring away", () => {
  const calls: [number, number][] = [];
  const result = pickWithAssist((dx, dy) => { calls.push([dx, dy]); return dx === 0 && dy === 0 ? "wall" : "opening"; });
  assert.equal(result, "wall");
  assert.deepEqual(calls, [[0, 0]]);
});

test("a click that misses picks the object a few pixels away, nearest ring first", () => {
  assert.equal(pickWithAssist(boxAt(-4, -9, 4, -5)), "box"); // 5 px above the click: inside the first ring's reach
  assert.equal(pickWithAssist(boxAt(-4, -13, 4, -11)), "box"); // 11 to 13 px above: only the outer ring reaches it
  const order: number[] = [];
  pickWithAssist((dx, dy) => { order.push(Math.round(Math.hypot(dx, dy))); return null; });
  assert.deepEqual([...new Set(order)], [0, ...PICK_ASSIST_RADII]);
});

test("nothing further than the largest radius is picked", () => {
  const far = Math.max(...PICK_ASSIST_RADII) + 3;
  assert.equal(pickWithAssist(boxAt(-2, -far - 2, 2, -far)), null);
  assert.equal(pickWithAssist(() => null), null);
});

test("the ring has eight points all at the stated distance", () => {
  const ring = ringOffsets(12);
  assert.equal(ring.length, 8);
  for (const [dx, dy] of ring) assert.ok(Math.abs(Math.hypot(dx, dy) - 12) < 1e-9);
});

test("hidden parts in front of a visible one are passed over, nearest visible hit wins", () => {
  const hidden = new Set(["roof", "wall-1"]);
  const visible = (id: string) => !hidden.has(id);
  const idOf = (hit: string | null) => hit;
  assert.equal(firstVisible(["roof", "wall-1", "opening-2", "wall-3"], idOf, visible), "opening-2");
  assert.equal(firstVisible(["opening-2", "roof"], idOf, visible), "opening-2");
  assert.equal(firstVisible(["roof", "wall-1"], idOf, visible), null);
  assert.equal(firstVisible([], idOf, visible), null);
  assert.equal(firstVisible([null, "wall-3"], idOf, visible), "wall-3");
});

test("a press and release that travel further than the click distance are a drag, so nothing is selected", () => {
  assert.equal(movedLikeADrag({ x: 100, y: 100 }, { x: 100, y: 100 }), false);
  assert.equal(movedLikeADrag({ x: 100, y: 100 }, { x: 100 + DRAG_PX, y: 100 }), false);
  assert.equal(movedLikeADrag({ x: 100, y: 100 }, { x: 100 + DRAG_PX + 1, y: 100 }), true);
  assert.equal(movedLikeADrag({ x: 100, y: 100 }, { x: 103, y: 104 }), false);
  assert.equal(movedLikeADrag({ x: 100, y: 100 }, { x: 160, y: 140 }), true);
  // No recorded press (a keyboard-activated click) is never a drag.
  assert.equal(movedLikeADrag(null, { x: 5, y: 5 }), false);
});
