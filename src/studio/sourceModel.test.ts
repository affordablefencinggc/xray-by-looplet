import assert from "node:assert/strict";
import test from "node:test";
import { parsePresentationModel } from "./sourceModel.ts";

function model() {
  return {
    schema: "xray.presentation-model/v1",
    source: { sha256: "a".repeat(64), name: "fixture.dxf", units: "mm" },
    coordinateSystem: "source X/Y with source Z height",
    presentationOnly: true,
    heightBasis: "assumed",
    heightNote: "Assumed height is visual only.",
    bounds: { min: [0, 0, 0], max: [2, 3, 4] },
    objects: [{ nodeId: "column-1", type: "COLUMN", trade: "structural", heightTier: "needs-human",
      box: [0, 0, 0, 2, 3, 4], source: { id: "column-1", layer: "COLUMNS", path: ["column-1"], attributes: { mark: "C1" } } }],
    byType: { COLUMN: 1 },
    roundtrip: { ok: true, byType: { COLUMN: 1 }, mismatches: {} },
  };
}

test("accepts source-linked presentation geometry and display assumptions", () => {
  const checked = parsePresentationModel(model());
  assert.equal(checked.presentationOnly, true);
  assert.equal(checked.objects[0].source.attributes.mark, "C1");
});

test("rejects a presentation model with count drift", () => {
  const input = model();
  input.byType.COLUMN = 2;
  assert.throws(() => parsePresentationModel(input), /type counts/);
});

test("rejects duplicate component ids and invalid box extents", () => {
  const input = model();
  input.objects.push({ ...input.objects[0], box: [0, 0, 0, 0, 3, 4] });
  input.byType.COLUMN = 2;
  assert.throws(() => parsePresentationModel(input));
});
