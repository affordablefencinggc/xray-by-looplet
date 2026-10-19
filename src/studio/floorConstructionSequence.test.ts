import assert from "node:assert/strict";
import test from "node:test";
import type { PresentationModel, PresentationPart } from "./sourceModel.ts";
import { buildFloorConstructionSequence, visibleFloorConstructionPartIds } from "./floorConstructionSequence.ts";

const sourceHash = "a".repeat(64);

function part(nodeId: string, type: string): PresentationPart {
  return {
    nodeId,
    type,
    trade: "test",
    heightTier: "needs-human",
    box: [0, 0, 0, 1, 1, 1],
    source: { id: `source-${nodeId}`, layer: type, path: [], attributes: { page: 1 } },
  };
}

function model(objects: PresentationPart[], sha256 = sourceHash): PresentationModel {
  const byType = Object.fromEntries([...new Set(objects.map((entry) => entry.type))]
    .map((type) => [type, objects.filter((entry) => entry.type === type).length]));
  return {
    schema: "xray.presentation-model/v1",
    source: { sha256, name: "synthetic-plan.pdf", units: "m" },
    coordinateSystem: "synthetic test coordinates",
    presentationOnly: true,
    heightBasis: "assumed",
    heightNote: "Test display geometry only.",
    bounds: { min: [0, 0, 0], max: [1, 1, 1] },
    objects,
    byType,
    roundtrip: { ok: true, byType, mismatches: {} },
  };
}

test("construction stages keep the foundation unresolved and reveal only current-source parts cumulatively", () => {
  const trace = model([part("wall-a", "wall"), part("opening-a", "opening")]);
  const framed = model([
    part("wall-a", "wall"),
    part("opening-a", "opening"),
    part("frame-stud-b", "frame-stud"),
    part("frame-top", "frame-top-plate"),
    part("frame-stud-a", "frame-stud"),
  ]);
  const stages = buildFloorConstructionSequence(trace, framed);

  assert.equal(stages[0]!.state, "unresolved");
  assert.equal(stages[0]!.stepPartIds.length, 0);
  assert.deepEqual(visibleFloorConstructionPartIds(stages[0]!, 99), ["wall-a", "opening-a"]);
  assert.deepEqual(stages[1]!.stepPartIds, ["wall-a", "opening-a"]);
  assert.deepEqual(visibleFloorConstructionPartIds(stages[1]!, 1), ["wall-a"]);
  assert.deepEqual(stages[2]!.contextPartIds, ["wall-a", "opening-a"]);
  assert.deepEqual(stages[2]!.stepPartIds, ["frame-stud-b", "frame-top", "frame-stud-a"]);
  assert.deepEqual(visibleFloorConstructionPartIds(stages[2]!, 2), ["wall-a", "opening-a", "frame-stud-b", "frame-top"]);
  assert.deepEqual(visibleFloorConstructionPartIds(stages[2]!, 99), ["wall-a", "opening-a", "frame-stud-b", "frame-top", "frame-stud-a"]);
});

test("construction stages wait without a trace and reject cross-source or incomplete framed models", () => {
  const waiting = buildFloorConstructionSequence(null, null);
  assert.equal(waiting[1]!.state, "waiting");
  assert.equal(waiting[2]!.state, "waiting");

  const orphanFraming = buildFloorConstructionSequence(null, model([
    part("wall-a", "wall"),
    part("frame-a", "frame-stud"),
  ]));
  assert.equal(orphanFraming[2]!.state, "waiting");
  assert.deepEqual(orphanFraming[2]!.contextPartIds, []);
  assert.deepEqual(orphanFraming[2]!.stepPartIds, []);

  const trace = model([part("wall-a", "wall")]);
  assert.throws(() => buildFloorConstructionSequence(trace, model([part("wall-a", "wall"), part("frame-a", "frame-stud")], "b".repeat(64))), /same active drawing/);
  assert.throws(() => buildFloorConstructionSequence(trace, model([part("wall-other", "wall"), part("frame-a", "frame-stud")])), /does not retain every source-traced part/);
});
