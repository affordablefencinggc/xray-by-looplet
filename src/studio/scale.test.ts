import test from "node:test";
import assert from "node:assert/strict";
import {
  engineScaleForSheet,
  markupValue,
  rescaleSheetMarkups,
  sheetScale,
  sheetsMissingScale,
} from "./scale.ts";
import type { Markup } from "./store.ts";

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

test("markupValue derives length, area and count from points and scale", () => {
  assert.equal(markupValue("length", [{ x: 0, y: 0 }, { x: 3, y: 4 }], 2), 10);
  assert.equal(markupValue("sketch", [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }], 0.5), 3.5);
  // Area scales with the square of the scale.
  assert.equal(markupValue("area", square, 0.1), 1);
  assert.equal(markupValue("count", [{ x: 1, y: 1 }], 99), 1);
});

test("rescaleSheetMarkups re-derives only the target sheet and never touches counts", () => {
  const markups: Markup[] = [
    { id: "a", kind: "length", label: "L", value: 10, unit: "m", sheet: 0, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] },
    { id: "b", kind: "area", label: "A", value: 100, unit: "m²", sheet: 0, points: square },
    { id: "c", kind: "count", label: "C", value: 1, unit: "ea", sheet: 0, points: [{ x: 1, y: 1 }] },
    { id: "d", kind: "length", label: "L", value: 10, unit: "m", sheet: 1, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] },
  ];
  // Calibrating AFTER measuring must correct the existing numbers.
  const next = rescaleSheetMarkups(markups, 0, 0.5);
  assert.equal(next[0].value, 5);
  assert.equal(next[1].value, 25);
  assert.equal(next[2].value, 1);
  assert.equal(next[3].value, 10, "another sheet keeps its own scale");
  assert.equal(markups[0].value, 10, "input is not mutated");
});

test("sheetScale only reports a scale the user actually set", () => {
  assert.equal(sheetScale({}, 0), null);
  assert.equal(sheetScale({ 2: 0.04 }, 2), 0.04);
  assert.equal(sheetScale({ 2: 0 }, 2), null);
  assert.equal(sheetScale({ 2: Number.NaN }, 2), null);
});

test("sheetsMissingScale lists sheets with measurements but no scale, ignoring counts", () => {
  const m = (sheet: number, kind: Markup["kind"]): Markup => ({
    id: `${sheet}-${kind}`, kind, label: kind, value: 1, unit: "m", sheet, points: [],
  });
  const markups = [m(0, "length"), m(2, "area"), m(2, "length"), m(4, "count")];
  assert.deepEqual(sheetsMissingScale(markups, { 0: 0.05 }), [2]);
  assert.deepEqual(sheetsMissingScale(markups, {}), [0, 2]);
});

test("engineScaleForSheet offers only a verified scale, in metres per PDF point", () => {
  const takeoff = {
    document: {
      pages: [
        { n: 1, scale: { value: "1:100", mmPerPt: 35.2777, methods: ["titleblock-scale"], confidence: 1, verified: true } },
        { n: 2, scale: { value: "1:100", mmPerPt: 35.2777, methods: ["paper-size"], confidence: 1, verified: false } },
        { n: 3, scale: { value: null, mmPerPt: null, methods: [], confidence: 0, verified: false } },
      ],
    },
  };
  const first = engineScaleForSheet(takeoff, 0);
  assert.ok(first);
  assert.equal(first.label, "1:100");
  assert.ok(Math.abs(first.scaleM - 0.0352777) < 1e-9);
  assert.equal(engineScaleForSheet(takeoff, 1), null, "paper-size prior is a guess, not a scale");
  assert.equal(engineScaleForSheet(takeoff, 2), null);
  assert.equal(engineScaleForSheet(takeoff, 9), null);
  assert.equal(engineScaleForSheet(null, 0), null);
  assert.equal(engineScaleForSheet({ document: {} }, 0), null);
});
