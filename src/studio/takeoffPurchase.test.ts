import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultJob, fencingJobSchema, type TakeoffItem } from "./domain.ts";
import {
  TakeoffItemError,
  addTakeoffItem,
  computeTakeoffTotals,
  purchaseQuantity,
  takeoffEvidenceCsv,
  takeoffItemsCsv,
  updateTakeoffItem,
  type TakeoffMeasurement,
} from "./takeoffItems.ts";

const measurement = (entityId: string, kind: "length" | "area" | "count", quantity: number, itemId: string): TakeoffMeasurement => ({
  entityType: kind === "length" ? "run" : kind === "area" ? "area" : "marker",
  entityId, label: entityId, sheet: 0, kind,
  unit: kind === "length" ? "m" : kind === "area" ? "m²" : "ea",
  quantity, reason: null, itemId,
});

describe("T-11 stock lengths, packs and wastage", () => {
  it("rounds purchased packs up and keeps net, order and purchased quantities distinct", () => {
    const fence: TakeoffItem = { id: "f", name: "Fence rail", kind: "length", wastePercent: 10, packSize: 6, note: "" };
    const job = { ...createDefaultJob("2026-10-22T00:00:00.000Z"), takeoffItems: [fence] };
    const totals = computeTakeoffTotals(job, [measurement("r1", "length", 25, "f")]);
    const [total] = totals.items;
    assert.equal(total.quantity, 25, "net measured demand");
    assert.ok(Math.abs(total.orderQuantity - 27.5) < 1e-9, "10% allowance");
    assert.deepEqual({ ...total.purchase, surplusQuantity: Math.round(total.purchase!.surplusQuantity * 1000) / 1000 }, { packSize: 6, packs: 5, purchasedQuantity: 30, surplusQuantity: 2.5 });
  });

  it("buys no extra pack for an exact multiple, even with floating-point noise", () => {
    assert.equal(purchaseQuantity(24, 6)!.packs, 4);
    assert.equal(purchaseQuantity(24 + 1e-12, 6)!.packs, 4);
    assert.equal(purchaseQuantity(24.001, 6)!.packs, 5);
    assert.equal(purchaseQuantity(0, 6)!.packs, 0);
    assert.equal(purchaseQuantity(12, undefined), null);
  });

  it("buys whole packs of counted items and square-metre packs", () => {
    const items: TakeoffItem[] = [
      { id: "c", name: "Brackets", kind: "count", wastePercent: 10, packSize: 4, note: "" },
      { id: "a", name: "Sheeting", kind: "area", wastePercent: 0, packSize: 10, note: "" },
      { id: "n", name: "Loose", kind: "length", wastePercent: 0, note: "" },
    ];
    const job = { ...createDefaultJob("2026-10-22T00:00:00.000Z"), takeoffItems: items };
    const totals = computeTakeoffTotals(job, [
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => measurement("m" + n, "count", 1, "c")),
      measurement("a1", "area", 17.3, "a"),
      measurement("l1", "length", 9, "n"),
    ]);
    const [brackets, sheeting, loose] = totals.items;
    assert.equal(brackets.orderQuantity, 8, "7 x 1.1 = 7.7 rounds up to 8");
    assert.equal(brackets.purchase!.packs, 2);
    assert.equal(brackets.purchase!.purchasedQuantity, 8);
    assert.equal(sheeting.purchase!.packs, 2, "17.3 m2 needs two 10 m2 packs");
    assert.equal(sheeting.purchase!.purchasedQuantity, 20);
    assert.equal(loose.purchase, null, "an item with no pack size is bought as measured");
  });

  it("an excluded or held measurement does not change another measurement's count silently", () => {
    const item: TakeoffItem = { id: "f", name: "Fence rail", kind: "length", wastePercent: 0, packSize: 6, note: "" };
    const job = { ...createDefaultJob("2026-10-22T00:00:00.000Z"), takeoffItems: [item] };
    const one = computeTakeoffTotals(job, [measurement("r1", "length", 6, "f")]).items[0];
    const two = computeTakeoffTotals(job, [measurement("r1", "length", 6, "f"), measurement("r2", "length", 6, "f")]).items[0];
    assert.equal(one.purchase!.packs, 1);
    assert.equal(two.purchase!.packs, 2);
  });

  it("validates a pack size on add and update, and clears it with null", () => {
    const { items } = addTakeoffItem([], { name: "Rail", kind: "length", wastePercent: 5, packSize: 6 });
    assert.equal(items[0].packSize, 6);
    assert.equal(fencingJobSchema.shape.takeoffItems.safeParse([items[0]]).success, true, "the saved schema accepts a pack size");
    assert.throws(() => addTakeoffItem([], { name: "Bad", kind: "length", packSize: 0 }), TakeoffItemError);
    assert.throws(() => addTakeoffItem([], { name: "Bad", kind: "length", packSize: -2 }), TakeoffItemError);
    assert.throws(() => addTakeoffItem([], { name: "Bad", kind: "count", packSize: 2.5 }), /whole number/);
    const edited = updateTakeoffItem(items, [], items[0].id, { packSize: 4.5 });
    assert.equal(edited[0].packSize, 4.5);
    assert.equal(edited[0].wastePercent, 5, "other fields are untouched");
    const cleared = updateTakeoffItem(edited, [], items[0].id, { packSize: null });
    assert.equal("packSize" in cleared[0], false, "null clears the pack size");
    assert.equal(updateTakeoffItem(edited, [], items[0].id, { name: "Rail 2" })[0].packSize, 4.5, "an unrelated edit keeps it");
    assert.throws(() => updateTakeoffItem(items, [], items[0].id, { packSize: Number.NaN }), TakeoffItemError);
  });

  it("both CSV exports carry the pack size, packs, purchased and surplus quantity", () => {
    const item: TakeoffItem = { id: "f", name: "Fence rail", kind: "length", wastePercent: 10, packSize: 6, note: "" };
    const job = { ...createDefaultJob("2026-10-22T00:00:00.000Z"), takeoffItems: [item] };
    const totals = computeTakeoffTotals(job, [measurement("r1", "length", 25, "f")]);
    const summary = takeoffItemsCsv(totals, "Synthetic drawing").replace("﻿", "").trim().split("\r\n");
    const head = summary[0].split(",").map((cell) => cell.replaceAll('"', ""));
    for (const name of ["PackSize (m or m2 or ea per Unit)", "PacksToBuy", "PurchasedQuantity (m or m2 or ea per Unit)", "SurplusQuantity (m or m2 or ea per Unit)"]) assert.ok(head.includes(name), name);
    const all = summary.map((line) => line.split(",").map((cell) => cell.replaceAll('"', ""))).find((cells) => cells[4] === "all")!;
    const at = (name: string) => all[head.indexOf(name)];
    assert.deepEqual([at("PackSize (m or m2 or ea per Unit)"), at("PacksToBuy"), at("PurchasedQuantity (m or m2 or ea per Unit)"), at("SurplusQuantity (m or m2 or ea per Unit)")], ["6", "5", "30", "2.5"]);
    assert.equal(at("Quantity (m or m2 or ea per Unit)"), "25", "the net quantity is still its own column");
    assert.equal(at("OrderQuantity (m or m2 or ea per Unit)"), "27.5", "the order quantity is still its own column");
    assert.ok(summary.every((line) => line.split(",").length === head.length), "every row has the same number of cells");
    const evidence = takeoffEvidenceCsv(totals, { measurements: [], sourceLinks: new Map() }).replace("﻿", "").trim().split("\r\n");
    const ehead = evidence[0].split(",").map((cell) => cell.replaceAll('"', ""));
    for (const name of ["Pack size (m or m2 or ea per Unit)", "Packs to buy", "Purchased quantity (m or m2 or ea per Unit)", "Surplus quantity (m or m2 or ea per Unit)"]) assert.ok(ehead.includes(name), name);
    const total = evidence.map((line) => line.split(",").map((cell) => cell.replaceAll('"', ""))).find((cells) => cells[0] === "item-total")!;
    assert.equal(total[ehead.indexOf("Packs to buy")], "5");
    assert.equal(total[ehead.indexOf("Purchased quantity (m or m2 or ea per Unit)")], "30");
  });
});
