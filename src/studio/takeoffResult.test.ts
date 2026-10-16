import test from "node:test";
import { parseViewMap } from "./cadViewMap.ts";
import assert from "node:assert/strict";
import {
  displayUnit,
  evidencePages,
  groupByTrade,
  parseTakeoff,
  resolveEvidence,
  summarizeTakeoff,
} from "./takeoffResult.ts";

// Trimmed from a real engine run on engine/fixtures/shed-manners-aline.pdf.
const takeoff = {
  engine: { name: "xray", version: "1" },
  document: {
    pages: [
      {
        n: 1,
        widthPt: 842.88,
        heightPt: 595.92,
        scale: { value: "1:100", mmPerPt: 35.27, methods: ["titleblock-scale"], confidence: 1, verified: true },
        coverage: { structuredRatio: 0.36 },
      },
    ],
    coverage: { overallRatio: 0.334, lowPages: [3] },
  },
  entities: [
    { id: "e0-7", page: 0, type: "LABEL", value: "PORTAL", raw: "PORTAL", bbox: [10, 20, 50, 30], confidence: 1, source: "text" },
    { id: "e2-11", page: 2, type: "DIM", value: 6000, raw: "6000", bbox: [300, 200, 280, 190], confidence: 1, source: "text" },
    { id: "bad", page: 0, type: "DIM", raw: "x", bbox: [1, 2], confidence: 1 },
  ],
  checks: [
    { id: "chk-count-portal-rafter-p0", kind: "count", status: "pass", detail: "5 frames", delta: 0, evidence: ["e0-7", "e2-11"] },
    { id: "chk-flag", kind: "cross-sheet", status: "flag", detail: "off by 2", delta: -2, evidence: [] },
  ],
  quantities: [
    {
      id: "qty-frames", trade: "structural steel", item: "portal frames", qty: 5, unit: "ea",
      formula: "bays + 1 = 5", tier: "reconciled", evidence: ["e0-7", "chk-count-portal-rafter-p0"],
      notes: "", order_qty: null, allowances: [], purchase: [],
    },
    {
      id: "qty-steel", trade: "structural steel", item: "portal frame steel", qty: 87.7, unit: "lm",
      formula: "5 x 17.5388", tier: "single-source", evidence: ["e0-7"], notes: "no haunch allowance",
      order_qty: 92.1,
      allowances: [{ name: "wastage", factor: 0.05, source: "wastage 5% (default)" }],
      purchase: [{ stock_length_m: 12, count: 8, ordered_m: 96, offcut_m: 3.9, source: "stock lengths" }],
    },
    { id: "qty-clad", trade: "cladding", item: "wall cladding", qty: 183.5, unit: "m2", formula: "", tier: "weird-tier", evidence: [], notes: "", order_qty: null, allowances: [], purchase: [] },
    { id: "no-qty", trade: "x", item: "broken" },
    "not-an-object",
  ],
  review: [{ ref: "qty-clad", reason: "confirm openings" }, { ref: "x" }],
};

test("parseTakeoff reads quantities, checks, review and pages, skipping malformed rows", () => {
  const view = parseTakeoff(takeoff);
  assert.ok(view);
  assert.equal(view.quantities.length, 3);
  assert.equal(view.checks.length, 2);
  assert.deepEqual(view.review, [{ ref: "qty-clad", reason: "confirm openings" }]);
  assert.equal(view.entities.size, 2, "an entity with a short bbox is dropped");
  assert.equal(view.coverageRatio, 0.334);
  assert.deepEqual(view.lowCoveragePages, [3]);
  assert.deepEqual(view.pages[0], { n: 1, scaleLabel: "1:100", scaleVerified: true, structuredRatio: 0.36 });
});

test("an unknown tier is treated as needs-human, never as confident", () => {
  const view = parseTakeoff(takeoff);
  assert.equal(view?.quantities.find((q) => q.id === "qty-clad")?.tier, "needs-human");
});

test("purchase plan and allowances are carried through verbatim", () => {
  const steel = parseTakeoff(takeoff)?.quantities.find((q) => q.id === "qty-steel");
  assert.ok(steel);
  assert.equal(steel.orderQty, 92.1);
  assert.deepEqual(steel.allowances, [{ name: "wastage", factor: 0.05, source: "wastage 5% (default)" }]);
  assert.deepEqual(steel.purchase, [{ stockLengthM: 12, count: 8, orderedM: 96, offcutM: 3.9, source: "stock lengths" }]);
});

test("resolveEvidence follows a cited check to its entities and normalises boxes", () => {
  const view = parseTakeoff(takeoff)!;
  const frames = view.quantities.find((q) => q.id === "qty-frames")!;
  const boxes = resolveEvidence(view, frames.evidence);
  assert.deepEqual(boxes.map((b) => b.id).sort(), ["e0-7", "e2-11"]);
  const flipped = boxes.find((b) => b.id === "e2-11")!;
  assert.deepEqual(flipped.bbox, [280, 190, 300, 200], "reversed corners are normalised");
  assert.deepEqual(evidencePages(boxes), [0, 2]);
});

test("resolveEvidence skips unknown ids and cannot loop on a self-citing check", () => {
  const view = parseTakeoff({
    entities: [],
    checks: [{ id: "chk-a", kind: "k", status: "pass", detail: "", evidence: ["chk-a", "chk-b"] },
             { id: "chk-b", kind: "k", status: "pass", detail: "", evidence: ["chk-a"] }],
    quantities: [{ id: "q", trade: "t", item: "i", qty: 1, unit: "ea", tier: "reconciled", evidence: ["chk-a", "ghost"] }],
  })!;
  assert.deepEqual(resolveEvidence(view, ["chk-a", "ghost"]), []);
});

test("summarizeTakeoff and groupByTrade", () => {
  const view = parseTakeoff(takeoff)!;
  assert.deepEqual(summarizeTakeoff(view), {
    quantities: 3,
    byTier: { reconciled: 1, "single-source": 1, "needs-human": 1 },
    checksPassed: 1,
    checksFlagged: 1,
    reviewItems: 1,
  });
  assert.deepEqual(
    groupByTrade(view.quantities).map((g) => [g.trade, g.items.length]),
    [["structural steel", 2], ["cladding", 1]],
  );
});

test("parseTakeoff returns null when there is nothing to show", () => {
  assert.equal(parseTakeoff(null), null);
  assert.equal(parseTakeoff("nope"), null);
  assert.equal(parseTakeoff({ quantities: [], checks: [], entities: [] }), null);
});

test("displayUnit renders engine area and volume units", () => {
  assert.equal(displayUnit("m2"), "m²");
  assert.equal(displayUnit("m3"), "m³");
  assert.equal(displayUnit("lm"), "lm");
});

// ---- CAD sources: evidence is an entity handle resolved through the sheet map ----

const cadMap = parseViewMap({
  schema: "xray.view-map/v1", kind: "cad", source: "house.dxf",
  pages: [{ n: 1, widthPt: 2383.9, heightPt: 1683.8, ratio: "1:50", mmPerPt: 17.64, unit: "mm",
    unitBasis: "block name WIN_1200MM", unitVerified: true, unitMismatch: false }],
  handles: { "9B": [100, 200, 160, 260], A1: [500.5, 90, 400, 40] },
})!;

test("CAD evidence handles resolve to boxes on the converted sheet", () => {
  const view = parseTakeoff(
    {
      entities: [], checks: [],
      quantities: [{ id: "q-door", trade: "openings", item: "DOOR_900MM", qty: 3, unit: "ea", tier: "reconciled",
        evidence: ["9B", "9B/AC", "A1", "ghost"] }],
    },
    cadMap,
  )!;
  const boxes = resolveEvidence(view, view.quantities[0].evidence);
  assert.deepEqual(boxes.map((b) => b.id).sort(), ["9B", "9B/AC", "A1"]);
  assert.ok(boxes.every((b) => b.page === 0));
  assert.deepEqual(boxes.find((b) => b.id === "A1")?.bbox, [400, 40, 500.5, 90]);
});

test("without a sheet map a CAD handle stays unresolved rather than being invented", () => {
  const view = parseTakeoff({
    quantities: [{ id: "q", trade: "t", item: "i", qty: 1, unit: "ea", tier: "reconciled", evidence: ["9B"] }],
  })!;
  assert.deepEqual(resolveEvidence(view, ["9B"]), []);
});
