import assert from "node:assert/strict";
import test from "node:test";
import { checkDeliveryReceiving } from "./deliveryReceiving.ts";

const order = (orderId = "PO-1", lines: unknown[] = [{ itemCode: "TIMBER-90", unit: "lm", orderedQty: 100 }, { itemCode: "NAIL-60", unit: "box", orderedQty: 10 }]) => ({ orderId, orderedOn: "2026-10-10", lines });
const line = (itemCode: string, deliveredQty: number, rejectedQty = 0, unit = "lm", rejectionReason?: string) => ({ itemCode, unit, deliveredQty, rejectedQty, ...(rejectionReason === undefined ? {} : { rejectionReason }) });
const docket = (docketNumber: string, lines: unknown[], over: Record<string, unknown> = {}) => ({ docketNumber, orderId: "PO-1", deliveredOn: "2026-10-12", receivedBy: "Synthetic Storeman", lines, ...over });
const input = (dockets: unknown[], orders: unknown[] = [order()]) => ({ orders, dockets });
const find = (result: ReturnType<typeof checkDeliveryReceiving>, code: string) => result.orders[0].lines.find((entry) => entry.itemCode === code)!;

test("accepted is delivered minus rejected, summed over several dockets, and position follows ordered", () => {
  const result = checkDeliveryReceiving(input([
    docket("D1", [line("TIMBER-90", 60, 5, "lm", "Split lengths"), line("NAIL-60", 10, 0, "box")]),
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

// P-14 and F-09: rejections carry a reason; returns and supplier invoices or credit notes reconcile with what was kept.
const ret = (returnNumber: string, lines: unknown[], over: Record<string, unknown> = {}) => ({ returnNumber, orderId: "PO-1", returnedOn: "2026-10-15", lines, ...over });
const rline = (itemCode: string, returnedQty: number, reason = "Surplus", unit = "lm") => ({ itemCode, unit, returnedQty, reason });
const inv = (invoiceNumber: string, lines: unknown[], over: Record<string, unknown> = {}) => ({ invoiceNumber, orderId: "PO-1", invoicedOn: "2026-10-16", kind: "invoice", lines, ...over });
const iline = (itemCode: string, qty: number, unit = "lm") => ({ itemCode, unit, qty });
const full = (dockets: unknown[], returns: unknown[] = [], invoices: unknown[] = [], orders: unknown[] = [order()]) => ({ orders, dockets, returns, invoices });

test("P-14: kept is accepted minus returned; invoiced is invoices minus credit notes; each reconciles with what was kept", () => {
  const result = checkDeliveryReceiving(full(
    [docket("D1", [line("TIMBER-90", 110, 4, "lm", "Split lengths"), line("NAIL-60", 10, 0, "box")])],
    [ret("R1", [rline("TIMBER-90", 6)])],
    [inv("INV-1", [iline("TIMBER-90", 106), iline("NAIL-60", 10, "box")]), inv("CN-1", [iline("TIMBER-90", 6)], { kind: "credit-note", invoicedOn: "2026-10-18" })],
  ));
  const timber = find(result, "TIMBER-90");
  assert.deepEqual(
    [timber.orderedQty, timber.deliveredQty, timber.rejectedQty, timber.acceptedQty, timber.returnedQty, timber.keptQty, timber.outstandingQty, timber.position],
    [100, 110, 4, 106, 6, 100, 0, "complete"],
  );
  assert.deepEqual([timber.invoicedQty, timber.uninvoicedQty, timber.overInvoicedQty, timber.invoicePosition], [100, 0, 0, "matched"]);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.rejections, [{ docketNumber: "D1", orderId: "PO-1", itemCode: "TIMBER-90", unit: "lm", rejectedQty: 4, reason: "Split lengths", receivedBy: "Synthetic Storeman", deliveredOn: "2026-10-12" }]);
});

test("P-14: invoicing more than was kept is reported; invoicing less is shown as not yet invoiced", () => {
  const over = checkDeliveryReceiving(full([docket("D1", [line("TIMBER-90", 100)])], [ret("R1", [rline("TIMBER-90", 10)])], [inv("INV-1", [iline("TIMBER-90", 100)])]));
  const timber = find(over, "TIMBER-90");
  assert.deepEqual([timber.keptQty, timber.invoicedQty, timber.overInvoicedQty, timber.invoicePosition], [90, 100, 10, "over-invoiced"]);
  assert.deepEqual(over.issues, [{ kind: "invoiced-more-than-kept", orderId: "PO-1", itemCode: "TIMBER-90", unit: "lm", invoicedQty: 100, keptQty: 90 }]);
  const under = checkDeliveryReceiving(full([docket("D1", [line("TIMBER-90", 100)])], [], [inv("INV-1", [iline("TIMBER-90", 60.5)])]));
  assert.deepEqual([find(under, "TIMBER-90").uninvoicedQty, find(under, "TIMBER-90").invoicePosition], [39.5, "under-invoiced"]);
  assert.deepEqual(under.issues, []);
});

test("P-14: returning more than was accepted, a return dated before any delivery and a credit beyond what was invoiced are reported", () => {
  const result = checkDeliveryReceiving(full(
    [docket("D1", [line("TIMBER-90", 20)])],
    [ret("R1", [rline("TIMBER-90", 25)]), ret("R0", [rline("NAIL-60", 1, "Wrong size", "box")], { returnedOn: "2026-10-11" })],
    [inv("CN-9", [iline("NAIL-60", 2, "box")], { kind: "credit-note" })],
  ));
  assert.deepEqual(result.issues, [
    { kind: "returned-before-delivered", returnNumber: "R0", orderId: "PO-1" },
    { kind: "returned-more-than-accepted", orderId: "PO-1", itemCode: "TIMBER-90", unit: "lm", returnedQty: 25, acceptedQty: 20 },
    { kind: "returned-more-than-accepted", orderId: "PO-1", itemCode: "NAIL-60", unit: "box", returnedQty: 1, acceptedQty: 0 },
    { kind: "credited-more-than-invoiced", orderId: "PO-1", itemCode: "NAIL-60", unit: "box", creditedQty: 2, invoicedQty: 0 },
  ]);
  assert.equal(find(result, "TIMBER-90").keptQty, -5, "the impossible figure stays visible, not clamped");
});

test("P-14: duplicate numbers, unknown orders, items not on the order and other units are reported and not counted", () => {
  const result = checkDeliveryReceiving(full(
    [docket("D1", [line("TIMBER-90", 50)])],
    [ret("R1", [rline("TIMBER-90", 1)]), ret("R1", [rline("TIMBER-90", 1)]), ret("R2", [rline("TIMBER-90", 1)], { orderId: "PO-9" }), ret("R3", [rline("GHOST", 1), rline("TIMBER-90", 1, "Surplus", "m")])],
    [inv("I1", [iline("TIMBER-90", 1)]), inv("I1", [iline("TIMBER-90", 1)]), inv("I2", [iline("TIMBER-90", 1)], { orderId: "PO-9" }), inv("I3", [iline("GHOST", 1), iline("TIMBER-90", 1, "m")])],
  ));
  assert.deepEqual(result.issues.map((issue) => issue.kind), [
    "duplicate-return-number", "return-for-unknown-order", "return-item-not-on-order", "return-unit-differs-from-order",
    "duplicate-invoice-number", "invoice-for-unknown-order", "invoice-item-not-on-order", "invoice-unit-differs-from-order",
  ]);
  assert.deepEqual([find(result, "TIMBER-90").returnedQty, find(result, "TIMBER-90").invoicedQty], [1, 1]);
});

test("F-09: a rejection with no reason recorded is reported, and the rejected quantity still counts", () => {
  const result = checkDeliveryReceiving(full([docket("D1", [line("TIMBER-90", 60, 5)])]));
  assert.deepEqual(result.issues, [{ kind: "rejection-without-reason", docketNumber: "D1", itemCode: "TIMBER-90", rejectedQty: 5 }]);
  assert.equal(find(result, "TIMBER-90").acceptedQty, 55);
  assert.deepEqual(result.rejections.map((entry) => entry.reason), [null]);
  // An input without returns or invoices (an older draft) still reads, with nothing returned or invoiced.
  const older = checkDeliveryReceiving(input([docket("D1", [line("TIMBER-90", 100)])]));
  assert.deepEqual([find(older, "TIMBER-90").returnedQty, find(older, "TIMBER-90").keptQty, find(older, "TIMBER-90").invoicePosition], [0, 100, "under-invoiced"]);
});
