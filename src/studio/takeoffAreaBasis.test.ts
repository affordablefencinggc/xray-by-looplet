import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { itemAreaBases } from "./takeoffAreaBasis.ts";
import type { TakeoffMeasurement, TakeoffOverlapPair, TakeoffTotals } from "./takeoffItems.ts";
import type { TakeoffItem } from "./domain.ts";

const floor: TakeoffItem = { id: "i-floor", name: "Floor", kind: "area", wastePercent: 0, note: "" };
const roof: TakeoffItem = { id: "i-roof", name: "Roof", kind: "area", wastePercent: 0, note: "" };
const fence: TakeoffItem = { id: "i-fence", name: "Fence", kind: "length", wastePercent: 0, note: "" };

const area = (id: string, itemId: string | null, basis: "plan" | "sloped-surface" | "not-established", quantity: number | null): TakeoffMeasurement => ({
  entityType: "area", entityId: id, label: id, sheet: 0, kind: "area", unit: "m²", quantity, quantityOrigin: "manual", reason: quantity === null ? "not measured" : null, itemId,
  areaBasis: { basis, projectedAreaM2: basis === "not-established" ? null : 10, pitchDegrees: basis === "sloped-surface" ? 22.5 : null, formula: "" },
});

const totals = (items: TakeoffItem[], over: Partial<Pick<TakeoffTotals, "overlapPairs" | "overlapIssues">> = {}) =>
  ({ items: items.map((item) => ({ item })), overlapPairs: [], overlapIssues: [], ...over }) as unknown as Pick<TakeoffTotals, "items" | "overlapPairs" | "overlapIssues">;

const pair = (left: string, right: string, decision: TakeoffOverlapPair["decision"]): TakeoffOverlapPair => ({
  id: `${left}-${right}`, projectId: "p", documentId: "d", sourceSha256: "a".repeat(64), sheet: 0, itemId: floor.id,
  left: { entityType: "area", entityId: left, label: left, quantity: 10, geometryFingerprint: "b".repeat(64) },
  right: { entityType: "area", entityId: right, label: right, quantity: 10, geometryFingerprint: "c".repeat(64) },
  decision,
});

describe("T-05: the basis of the areas an item counts", () => {
  it("says an item counts only plan areas, or only sloped roof surfaces, with their number and sum", () => {
    const bases = itemAreaBases(totals([floor, roof]), [area("a1", floor.id, "plan", 20), area("a2", floor.id, "plan", 12.5), area("a3", roof.id, "sloped-surface", 32.47)]);
    assert.deepEqual(bases.get(floor.id), { plan: { count: 2, areaM2: 32.5 }, sloped: { count: 0, areaM2: 0 }, mixed: false });
    assert.deepEqual(bases.get(roof.id), { plan: { count: 0, areaM2: 0 }, sloped: { count: 1, areaM2: 32.47 }, mixed: false });
  });

  it("flags an item that adds plan areas and sloped roof surfaces together", () => {
    const bases = itemAreaBases(totals([floor]), [area("a1", floor.id, "plan", 20), area("a2", floor.id, "sloped-surface", 32.47)]);
    assert.deepEqual(bases.get(floor.id), { plan: { count: 1, areaM2: 20 }, sloped: { count: 1, areaM2: 32.47 }, mixed: true });
  });

  it("counts an area as the item's total does: not one without a quantity, not established, unassigned or not an area", () => {
    const run: TakeoffMeasurement = { entityType: "run", entityId: "r1", label: "r1", sheet: 0, kind: "length", unit: "m", quantity: 5, quantityOrigin: "manual", reason: null, itemId: fence.id };
    const bases = itemAreaBases(totals([floor, fence]), [
      area("a1", floor.id, "plan", 20),
      area("a2", floor.id, "sloped-surface", null),
      area("a3", floor.id, "not-established", null),
      area("a4", null, "sloped-surface", 30),
      area("a5", "i-gone", "sloped-surface", 30),
      run,
    ]);
    assert.deepEqual([...bases.keys()], [floor.id]);
    assert.deepEqual(bases.get(floor.id), { plan: { count: 1, areaM2: 20 }, sloped: { count: 0, areaM2: 0 }, mixed: false });
  });

  it("leaves out an area held for overlap review or excluded as a duplicate, and counts one reviewed as distinct", () => {
    const measurements = [area("a1", floor.id, "plan", 20), area("a2", floor.id, "sloped-surface", 25), area("a3", floor.id, "sloped-surface", 26)];
    const held = itemAreaBases(totals([floor], { overlapPairs: [pair("a1", "a2", null)] }), measurements);
    assert.deepEqual(held.get(floor.id), { plan: { count: 0, areaM2: 0 }, sloped: { count: 1, areaM2: 26 }, mixed: false }, "both areas of an undecided pair are held");
    const excluded = itemAreaBases(totals([floor], { overlapPairs: [pair("a2", "a3", "exclude-left")] }), measurements);
    assert.deepEqual(excluded.get(floor.id), { plan: { count: 1, areaM2: 20 }, sloped: { count: 1, areaM2: 26 }, mixed: true }, "the excluded one is left out");
    const distinct = itemAreaBases(totals([floor], { overlapPairs: [pair("a1", "a2", "include-both")] }), measurements);
    assert.deepEqual(distinct.get(floor.id), { plan: { count: 1, areaM2: 20 }, sloped: { count: 2, areaM2: 51 }, mixed: true });
    const incomplete = itemAreaBases(totals([floor], { overlapIssues: [{ entityKeys: ["area:a1", "area:a2", "area:a3"] }] as never }), measurements);
    assert.equal(incomplete.get(floor.id), undefined, "an incomplete scan holds them all");
  });
});
