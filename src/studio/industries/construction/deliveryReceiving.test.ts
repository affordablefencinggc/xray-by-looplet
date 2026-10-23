import assert from "node:assert/strict";
import test from "node:test";
import { checkDeliveryReceiving } from "./deliveryReceiving.ts";

const order = (orderId = "PO-1", lines: unknown[] = [{ itemCode: "TIMBER-90", unit: "lm", orderedQty: 100 }, { itemCode: "NAIL-60", unit: "box", orderedQty: 10 }]) => ({ orderId, orderedOn: "2026-10-10", lines });
const line = (itemCode: string, deliveredQty: number, rejectedQty = 0, unit = "lm") => ({ itemCode, unit, deliveredQty, rejectedQty });
const docket = (docketNumber: string, lines: unknown[], over: Record<string, unknown> = {}) => ({ docketNumber, orderId: "PO-1", deliveredOn: "2026-10-12", receivedBy: "Synthetic Storeman", lines, ...over });
const input = (dockets: unknown[], orders: unknown[] = [order()]) => ({ orders, dockets });
const find = (result: ReturnType<typeof checkDeliveryReceiving>, code: string) => result.orders[0].lines.find((entry) => entry.itemCode === code)!;

test("accepted is delivered minus rejected, summed over several dockets, and position follows ordered", () => {
  const result = checkDeliveryReceiving(input([
    docket("D1", [line("TIMBER-90", 60, 5), line("NAIL-60", 10, 0, "box")]),
    docket("D2", [line("TIMBER-90", 45)], { deliveredOn: "2026-10-14" }),
  ]));
  const timber = find(result, "TIMBER-90");
  assert.equal(timber.deliveredQty, 105);
  assert.equal(timber.rejectedQty, 5);
  assert.equal(timber.acceptedQty, 100);
  assert.equal(timber.position, "complete");
  assert.equal(find(result, "NAIL-60").position, "complete");
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
});

test("short and over are reported as positions with the outstanding quantity", () => {
  const short = checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 60, 5)])]));
  assert.equal(find(short, "TIMBER-90").position, "short");
  assert.equal(find(short, "TIMBER-90").outstandingQty, 45);
  assert.equal(find(short, "NAIL-60").acceptedQty, 0);
  const over = checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 120)])]));
  assert.equal(find(over, "TIMBER-90").position, "over");
  assert.equal(find(over, "TIMBER-90").outstandingQty, 0);
});

test("quantities add exactly in thousandths, not as floats", () => {
  const result = checkDeliveryReceiving(input(
    [docket("D1", [line("SAND", 0.1)]), docket("D2", [line("SAND", 0.2)])],
    [order("PO-1", [{ itemCode: "SAND", unit: "lm", orderedQty: 0.3 }])],
  ));
  assert.equal(find(result, "SAND").acceptedQty, 0.3);
  assert.equal(find(result, "SAND").position, "complete");
});

test("a quantity that is inexact in floating point (1.005) is still read as exactly 1005 thousandths", () => {
  const result = checkDeliveryReceiving(input(
    [docket("D1", [line("SAND", 1.005)])],
    [order("PO-1", [{ itemCode: "SAND", unit: "lm", orderedQty: 1.005 }])],
  ));
  assert.equal(find(result, "SAND").acceptedQty, 1.005);
  assert.equal(find(result, "SAND").position, "complete");
  assert.equal(find(result, "SAND").outstandingQty, 0);
});

test("a unit different from the order is reported and not counted or converted", () => {
  const result = checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 100, 0, "m")])]));
  assert.deepEqual(result.issues, [{ kind: "unit-differs-from-order", docketNumber: "D1", itemCode: "TIMBER-90", orderUnit: "lm", docketUnit: "m" }]);
  assert.equal(find(result, "TIMBER-90").acceptedQty, 0);
});

test("unknown order, item not on the order and an item listed twice are reported", () => {
  const unknownOrder = checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 1)], { orderId: "PO-9" })]));
  assert.deepEqual(unknownOrder.issues, [{ kind: "docket-for-unknown-order", docketNumber: "D1", orderId: "PO-9" }]);
  const stray = checkDeliveryReceiving(input([docket("D1", [line("PAINT", 1)])]));
  assert.deepEqual(stray.issues, [{ kind: "item-not-on-order", docketNumber: "D1", itemCode: "PAINT" }]);
  const twice = checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 10), line("TIMBER-90", 10)])]));
  assert.deepEqual(twice.issues, [{ kind: "item-listed-twice-on-docket", docketNumber: "D1", itemCode: "TIMBER-90" }]);
  assert.equal(find(twice, "TIMBER-90").deliveredQty, 10);
});

test("delivery before the order date, duplicate dockets and duplicate orders are reported", () => {
  const early = checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 1)], { deliveredOn: "2026-10-09" })]));
  assert.deepEqual(early.issues, [{ kind: "delivered-before-ordered", docketNumber: "D1", orderId: "PO-1" }]);
  const dup = checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 1)]), docket("D1", [line("TIMBER-90", 50)])]));
  assert.deepEqual(dup.issues, [{ kind: "duplicate-docket-number", docketNumber: "D1" }]);
  assert.equal(find(dup, "TIMBER-90").deliveredQty, 1);
  const dupOrder = checkDeliveryReceiving(input([], [order(), order()]));
  assert.deepEqual(dupOrder.issues, [{ kind: "duplicate-order-id", orderId: "PO-1" }]);
});

test("rejecting more than delivered, four decimals, negatives, zero order quantity and extra keys are refused, input unchanged", () => {
  assert.throws(() => checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 5, 6)])])));
  assert.throws(() => checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 1.0001)])])));
  assert.throws(() => checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", -1)])])));
  assert.throws(() => checkDeliveryReceiving(input([], [order("PO-1", [{ itemCode: "X", unit: "lm", orderedQty: 0 }])])));
  assert.throws(() => checkDeliveryReceiving({ ...input([]), extra: 1 }));
  assert.throws(() => checkDeliveryReceiving({ orders: [], dockets: [] }));
  const given = input([docket("D1", [line("TIMBER-90", 60, 5)])]);
  const snapshot = JSON.stringify(given);
  checkDeliveryReceiving(given);
  assert.equal(JSON.stringify(given), snapshot);
});

test("an item ordered twice in different units is reported and the second line is not added to the first", () => {
  // 100 lm of timber and 5 ea of the same item code: adding them would mix metres and each.
  const mixed = order("PO-1", [{ itemCode: "TIMBER-90", unit: "lm", orderedQty: 100 }, { itemCode: "TIMBER-90", unit: "ea", orderedQty: 5 }]);
  const result = checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 100)])], [mixed]));
  assert.deepEqual(result.issues, [{ kind: "order-line-unit-conflict", orderId: "PO-1", itemCode: "TIMBER-90", firstUnit: "lm", otherUnit: "ea" }]);
  const timber = find(result, "TIMBER-90");
  assert.equal(timber.unit, "lm");
  assert.equal(timber.orderedQty, 100);
  assert.equal(timber.position, "complete");
  // The same item twice in the same unit is still added, as before.
  const same = order("PO-1", [{ itemCode: "TIMBER-90", unit: "lm", orderedQty: 100 }, { itemCode: "TIMBER-90", unit: "lm", orderedQty: 20 }]);
  assert.equal(find(checkDeliveryReceiving(input([], [same])), "TIMBER-90").orderedQty, 120);
});
