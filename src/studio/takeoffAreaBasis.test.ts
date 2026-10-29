import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkupAreaBasis, areaBasisLine } from "./takeoffAreaBasis.ts";
import type { TakeoffAreaBasis, TakeoffMeasurement } from "./takeoffItems.ts";

// T-05 (2026-10-30): the markup list under the plan prints each area's basis with the same words as the Takeoff items list.
const basis = (kind: TakeoffAreaBasis["basis"], projectedAreaM2: number | null, pitchDegrees: number | null): TakeoffAreaBasis => ({ basis: kind, projectedAreaM2, pitchDegrees, formula: "" });
const area = (id: string, areaBasis: TakeoffAreaBasis | undefined, entityType: TakeoffMeasurement["entityType"] = "area"): TakeoffMeasurement => ({
  entityType, entityId: id, label: id, sheet: 0, kind: entityType === "area" ? "area" : "length", unit: entityType === "area" ? "m²" : "m", quantity: 10, quantityOrigin: "manual", reason: null, itemId: null,
  ...(areaBasis ? { areaBasis } : {}),
});

describe("T-05: an area's basis line", () => {
  it("says what the quantity rests on, a warning when it is not established", () => {
    assert.deepEqual(areaBasisLine(basis("plan", 20, null)), { kind: "plan", text: "Plan area", warning: false });
    assert.deepEqual(areaBasisLine(basis("sloped-surface", 30, 22.5)), { kind: "sloped-surface", text: "Sloped roof surface at 22.5° pitch", warning: false });
    assert.deepEqual(areaBasisLine(basis("sloped-surface", 30, 30.123)), { kind: "sloped-surface", text: "Sloped roof surface at 30.12° pitch", warning: false });
    assert.deepEqual(areaBasisLine(basis("sloped-surface", 30, null)), { kind: "sloped-surface", text: "Sloped roof surface", warning: false });
    assert.deepEqual(areaBasisLine(basis("not-established", 30, null)), { kind: "not-established", text: "Roof surface not established: the plan area is not the quantity", warning: true });
    assert.deepEqual(areaBasisLine(basis("not-established", null, null)), { kind: "not-established", text: "Basis not established", warning: true });
  });

  it("uses the same words as the Takeoff items list", () => {
    const view = readFileSync(new URL("./TakeoffItemsView.tsx", import.meta.url), "utf8");
    for (const words of ["Plan area", "`Sloped roof surface${pitch}`", "` at ${Number(basis.pitchDegrees.toFixed(2))}° pitch`", "Roof surface not established: the plan area is not the quantity", "Basis not established"]) {
      assert.ok(view.includes(words), `the Takeoff items list says: ${words}`);
    }
  });

  it("is printed under a markup that is an area with a basis, and nowhere else", () => {
    const measurements = [area("a1", basis("plan", 20, null)), area("a2", basis("not-established", 30, null)), area("a3", undefined), area("r1", undefined, "run")];
    const html = (markupId: string) => renderToStaticMarkup(createElement(MarkupAreaBasis, { markupId, measurements }));
    assert.equal(html("a1"), '<small class="markup-area-basis takeoff-muted" data-area-basis="plan">Plan area</small>');
    assert.equal(html("a2"), '<small class="markup-area-basis takeoff-warning" data-area-basis="not-established">Roof surface not established: the plan area is not the quantity</small>');
    assert.equal(html("a3"), "", "an area without a basis prints nothing");
    assert.equal(html("r1"), "", "a run prints nothing");
    assert.equal(html("gone"), "", "a markup with no measurement prints nothing");
  });
});
