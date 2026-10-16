import assert from "node:assert/strict";
import test from "node:test";
import { parsePresentationModel } from "./sourceModel.ts";

function fixture() {
  return {
    schema: "xray.presentation-model/v1",
    source: { sha256: "a".repeat(64), name: "source.dxf", units: "mm" },
    coordinateSystem: "Source X/Y are plan coordinates; source Z is presentation height.",
    presentationOnly: true,
    heightBasis: "assumed",
    heightNote: "Unspecified component heights are display assumptions.",
    bounds: { min: [0, 0, 0], max: [900, 120, 2100] },
    objects: [{
      nodeId: "door-1",
      type: "DOOR_900",
      trade: "openings",
      heightTier: "needs-human",
      box: [0, 0, 0, 900, 120, 2100],
      source: { id: "door-1", layer: "DOORS", path: ["door-1"], attributes: { mark: "D1" } },
    }],
    byType: { DOOR_900: 1 },
    roundtrip: { ok: true, byType: { DOOR_900: 1 }, mismatches: {} },
  };
}

test("accepts finite source-linked presentation geometry", () => {
  const model = parsePresentationModel(fixture());
  assert.ok(model);
  assert.equal(model.source.sha256, "a".repeat(64));
  assert.equal(model.objects[0].source.attributes.mark, "D1");
});

test("rejects duplicate identities, impossible boxes, and mismatched type totals", () => {
  const duplicate = fixture();
  duplicate.objects.push({ ...duplicate.objects[0] });
  assert.equal(parsePresentationModel(duplicate), null);

  const reversed = fixture();
  reversed.objects[0].box[3] = 0;
  assert.equal(parsePresentationModel(reversed), null);

  const wrongCount = fixture();
  wrongCount.byType.DOOR_900 = 4;
  assert.equal(parsePresentationModel(wrongCount), null);
});

test("rejects non-finite geometry before rendering", () => {
  const model = fixture();
  model.objects[0].box[0] = Number.NaN;
  assert.equal(parsePresentationModel(model), null);
});
