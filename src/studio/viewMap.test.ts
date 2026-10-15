import test from "node:test";
import assert from "node:assert/strict";
import { handleBox, parseViewMap } from "./viewMap.ts";
import { engineScaleForSheet } from "./scale.ts";
import { parseTakeoff, resolveEvidence } from "./takeoffResult.ts";

const raw = {
  schema: "xray.view-map/v1",
  kind: "cad",
  source: "plan.dxf",
  pages: [
    { n: 1, widthPt: 2383.9, heightPt: 1683.8, ratio: "1:20", mmPerPt: 7.0556, unit: "m",
      unitBasis: "header $INSUNITS", unitVerified: false, unitMismatch: false },
  ],
  handles: {
    "9B": [100, 200, 160, 260],
    "A1": [500.5, 90, 400, 40],   // reversed corners are normalised
    "bad": [1, 2],
  },
};

test("parseViewMap reads pages and handle boxes, dropping malformed ones", () => {
  const map = parseViewMap(raw);
  assert.ok(map);
  assert.equal(map.pages.length, 1);
  assert.equal(map.pages[0].ratio, "1:20");
  assert.deepEqual(Object.keys(map.handles).sort(), ["9B", "A1"]);
  assert.deepEqual(map.handles.A1, [400, 40, 500.5, 90]);
});

test("parseViewMap rejects other schemas and empty page lists", () => {
  assert.equal(parseViewMap(null), null);
  assert.equal(parseViewMap({ ...raw, schema: "other" }), null);
  assert.equal(parseViewMap({ ...raw, pages: [] }), null);
});

test("handleBox falls back from a nested INSERT chain to its root", () => {
  const map = parseViewMap(raw)!;
  assert.deepEqual(handleBox(map, "9B"), [100, 200, 160, 260]);
  assert.deepEqual(handleBox(map, "9B/AC/FF"), [100, 200, 160, 260]);
  assert.equal(handleBox(map, "ZZ"), null);
  assert.equal(handleBox(map, "ZZ/9B"), null, "only the ROOT of a chain is a fallback");
});

test("a converted sheet states an exact scale and explains its basis", () => {
  const map = parseViewMap(raw)!;
  const scale = engineScaleForSheet(null, 0, map);
  assert.ok(scale);
  assert.ok(Math.abs(scale.scaleM - 0.0070556) < 1e-9);
  assert.equal(scale.label, "1:20");
  assert.deepEqual(scale.methods, ["cad-units"]);
  assert.match(scale.note ?? "", /declared units \(m\)/);
  assert.match(scale.note ?? "", /not corroborated/);
});

test("a verified unit is described as confirmed, and an unknown unit offers no scale", () => {
  const verified = parseViewMap({
    ...raw,
    pages: [{ ...raw.pages[0], unitVerified: true, unitBasis: "block name DOOR_3FT (3ft ~ 3.00 units)" }],
  })!;
  assert.match(engineScaleForSheet(null, 0, verified)?.note ?? "", /confirmed by block name/);

  const unknown = parseViewMap({ ...raw, pages: [{ ...raw.pages[0], mmPerPt: null, ratio: null, unit: "" }] })!;
  assert.equal(engineScaleForSheet(null, 0, unknown), null);
  assert.equal(engineScaleForSheet(null, 1, parseViewMap(raw)), null, "no such page");
});

test("CAD evidence handles resolve to boxes on the converted sheet", () => {
  const map = parseViewMap(raw)!;
  const view = parseTakeoff(
    {
      entities: [],
      checks: [],
      quantities: [
        { id: "q-door", trade: "openings", item: "DOOR_900", qty: 3, unit: "ea", tier: "reconciled",
          evidence: ["9B", "9B/AC", "A1", "ghost"] },
      ],
    },
    map,
  )!;
  const boxes = resolveEvidence(view, view.quantities[0].evidence);
  assert.deepEqual(boxes.map((b) => b.id).sort(), ["9B", "9B/AC", "A1"]);
  assert.ok(boxes.every((b) => b.page === 0));
  assert.deepEqual(boxes.find((b) => b.id === "A1")?.bbox, [400, 40, 500.5, 90]);
});

test("without a view map CAD handles stay unresolved rather than being invented", () => {
  const view = parseTakeoff({
    quantities: [{ id: "q", trade: "t", item: "i", qty: 1, unit: "ea", tier: "reconciled", evidence: ["9B"] }],
  })!;
  assert.deepEqual(resolveEvidence(view, ["9B"]), []);
});
