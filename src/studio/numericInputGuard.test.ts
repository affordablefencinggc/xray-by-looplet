import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { guardNumericInput, guardOptionalNumericInput } from "./numericInputGuard.ts";

describe("numericInputGuard", () => {
  it("rejects letters, NaN, Infinity, hex, commas, and blank input", () => {
    for (const bad of ["", "   ", "abc", "12px", "100mm", "NaN", "Infinity", "-Infinity", "0x10", "5,4", "1,000"]) {
      const res = guardNumericInput(bad, { label: "Wall height", unit: "mm" });
      assert.equal(res.ok, false, `expected "${bad}" to be rejected`);
      assert.equal(res.value, null);
      assert.ok(typeof res.error === "string" && res.error.length > 0);
    }
  });

  it("rejects <= 0 for positive dimensions/heights/thicknesses/quantities (-500, 0-height fence, 0-thick slab)", () => {
    const negFence = guardNumericInput("-500", { mode: "positive", label: "Fence height", unit: "mm" });
    assert.equal(negFence.ok, false);
    assert.match(negFence.error!, /negative/i);

    const zeroFence = guardNumericInput("0", { mode: "positive", label: "Fence height", unit: "mm" });
    assert.equal(zeroFence.ok, false);
    assert.match(zeroFence.error!, /greater than zero/i);

    const zeroSlab = guardNumericInput("0.00", { mode: "positive", label: "Slab thickness", unit: "mm" });
    assert.equal(zeroSlab.ok, false);
    assert.match(zeroSlab.error!, /greater than zero/i);

    const negZero = guardNumericInput("-0", { mode: "positive", label: "Wall length", unit: "mm" });
    assert.equal(negZero.ok, false);
  });

  it("rejects fractional whole-counts (0.5 gates/posts/floors) when integer: true", () => {
    const halfGate = guardNumericInput("0.5", { mode: "positive", integer: true, label: "Gate count" });
    assert.equal(halfGate.ok, false);
    assert.match(halfGate.error!, /whole number/i);

    const fracPosts = guardNumericInput("3.25", { mode: "positive", integer: true, label: "Post count" });
    assert.equal(fracPosts.ok, false);
    assert.match(fracPosts.error!, /whole number/i);

    const fracFloors = guardNumericInput("1.5", { mode: "positive", integer: true, label: "Floors" });
    assert.equal(fracFloors.ok, false);
    assert.match(fracFloors.error!, /whole number/i);
  });

  it("rejects >= 1e9 values including 1000000000 and 1e9", () => {
    for (const huge of ["1000000000", "1e9", "2500000000", "-1000000000", "-1e9"]) {
      const res = guardNumericInput(huge, { mode: "signed", label: "Coordinate", unit: "mm" });
      assert.equal(res.ok, false, `expected "${huge}" to be rejected`);
      assert.match(res.error!, /less than 1,000,000,000/);
    }
    assert.deepEqual(guardNumericInput("999999999", { mode: "positive" }), { ok: true, value: 999999999, error: null });
  });

  it("accepts valid decimals and valid integers within bounds", () => {
    assert.deepEqual(guardNumericInput("5.4", { mode: "positive", label: "Length" }), { ok: true, value: 5.4, error: null });
    assert.deepEqual(guardNumericInput(".5", { mode: "positive", label: "Length" }), { ok: true, value: 0.5, error: null });
    assert.deepEqual(guardNumericInput("2400.75", { mode: "positive", label: "Height" }), { ok: true, value: 2400.75, error: null });
    assert.deepEqual(guardNumericInput(" 12 ", { mode: "positive", integer: true, label: "Panels" }), { ok: true, value: 12, error: null });
    assert.deepEqual(guardNumericInput("0", { mode: "nonnegative", label: "Sill" }), { ok: true, value: 0, error: null });
  });

  it("accepts signed coordinates (negative, zero, positive) when mode is signed", () => {
    assert.deepEqual(guardNumericInput("-500", { mode: "signed", label: "Start X", unit: "mm" }), { ok: true, value: -500, error: null });
    assert.deepEqual(guardNumericInput("-1250.5", { mode: "signed", label: "Start Y", unit: "mm" }), { ok: true, value: -1250.5, error: null });
    assert.deepEqual(guardNumericInput("0", { mode: "signed", label: "Origin X", unit: "mm" }), { ok: true, value: 0, error: null });
    assert.deepEqual(guardNumericInput("4500", { mode: "signed", label: "End X", unit: "mm" }), { ok: true, value: 4500, error: null });
  });

  it("enforces inclusive min and max bounds", () => {
    const low = guardNumericInput("200", { mode: "positive", min: 300, max: 12000, label: "Door width", unit: "mm" });
    assert.equal(low.ok, false);
    assert.match(low.error!, /at least 300 mm/);

    const high = guardNumericInput("15000", { mode: "positive", min: 300, max: 12000, label: "Door width", unit: "mm" });
    assert.equal(high.ok, false);
    assert.match(high.error!, /at most 12,000 mm/);
  });

  it("supports optional numeric inputs returning null when blank and validating non-empty input", () => {
    assert.deepEqual(guardOptionalNumericInput("", { mode: "nonnegative", max: 100 }), { ok: true, value: null, error: null });
    assert.deepEqual(guardOptionalNumericInput("   ", { mode: "nonnegative", max: 100 }), { ok: true, value: null, error: null });
    assert.deepEqual(guardOptionalNumericInput("10", { mode: "nonnegative", max: 100 }), { ok: true, value: 10, error: null });
    assert.equal(guardOptionalNumericInput("-5", { mode: "nonnegative", max: 100, label: "Tax %" }).ok, false);
  });
});
