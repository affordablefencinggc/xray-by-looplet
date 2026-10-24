import assert from "node:assert/strict";
import test from "node:test";
import { toggleHiddenKind, traceKindLabel, traceKinds, visibleIdentities } from "./planTraceVisibility.ts";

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
