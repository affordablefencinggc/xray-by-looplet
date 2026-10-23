import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionDeliveryDocket,
  createEmptyConstructionDeliveryDocketLine,
  createEmptyConstructionDeliveryOrder,
  createEmptyConstructionDeliveryOrderLine,
  createEmptyConstructionForm,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";

const order = (over = {}) => ({ ...createEmptyConstructionDeliveryOrder(), orderId: "PO-1", orderedOn: "2026-10-10", ...over });
const oline = (over = {}) => ({ ...createEmptyConstructionDeliveryOrderLine(), orderId: "PO-1", itemCode: "TIMBER-90", unit: "lm", orderedQty: "100", ...over });
const docket = (over = {}) => ({ ...createEmptyConstructionDeliveryDocket(), docketNumber: "D1", orderId: "PO-1", deliveredOn: "2026-10-12", receivedBy: "Storeman", ...over });
const dline = (over = {}) => ({ ...createEmptyConstructionDeliveryDocketLine(), docketNumber: "D1", itemCode: "TIMBER-90", unit: "lm", deliveredQty: "60", rejectedQty: "0", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({
  ...createEmptyConstructionForm(), deliveryOrders: [order()], deliveryOrderLines: [oline()], deliveryDockets: [docket()], deliveryDocketLines: [dline()], ...over,
});
const timber = (result: ReturnType<typeof calculateConstructionForm>) => result.deliveryReceiving!.orders[0].lines.find((entry) => entry.itemCode === "TIMBER-90")!;

test("accepted is delivered minus rejected over several dockets, and the position follows what was ordered", () => {
  const result = calculateConstructionForm(form({
    deliveryDockets: [docket(), docket({ docketNumber: "D2", deliveredOn: "2026-10-14" })],
    deliveryDocketLines: [dline({ deliveredQty: "60", rejectedQty: "5" }), dline({ docketNumber: "D2", deliveredQty: "45", rejectedQty: "0" })],
  }));
  assert.equal(timber(result).deliveredQty, 105);
  assert.equal(timber(result).acceptedQty, 100);
  assert.equal(timber(result).position, "complete");
  assert.deepEqual(result.deliveryReceiving!.issues, []);
  assert.equal(result.rfiRegister, null);
});

test("short and over are shown and a quantity of 0.29 and 1.005 is exact", () => {
  assert.equal(timber(calculateConstructionForm(form())).position, "short");
  assert.equal(timber(calculateConstructionForm(form())).outstandingQty, 40);
  assert.equal(timber(calculateConstructionForm(form({ deliveryDocketLines: [dline({ deliveredQty: "120" })] }))).position, "over");
  const exact = calculateConstructionForm(form({ deliveryOrderLines: [oline({ orderedQty: "1.005" })], deliveryDocketLines: [dline({ deliveredQty: "0.29", rejectedQty: "0" })] }));
  assert.equal(timber(exact).deliveredQty, 0.29);
  assert.equal(timber(exact).outstandingQty, 0.715);
});

test("an item in another unit, an item not on the order, a repeated line and an early docket are reported", () => {
  const result = calculateConstructionForm(form({
    deliveryDocketLines: [dline({ unit: "ea" }), dline({ itemCode: "NAIL-60" }), dline({ deliveredQty: "10" }), dline({ deliveredQty: "5" })],
    deliveryDockets: [docket({ deliveredOn: "2026-10-01" })],
  }));
  const kinds: string[] = result.deliveryReceiving!.issues.map((issue) => issue.kind);
  for (const kind of ["delivered-before-ordered", "unit-differs-from-order", "item-not-on-order", "item-listed-twice-on-docket"]) assert.ok(kinds.includes(kind), kind);
});

test("a docket for an order that is not listed is reported and not counted", () => {
  const result = calculateConstructionForm(form({ deliveryDockets: [docket({ orderId: "PO-9" })] }));
  assert.deepEqual(result.deliveryReceiving!.issues.map((issue) => issue.kind), ["docket-for-unknown-order"]);
  assert.equal(timber(result).deliveredQty, 0);
});

test("an item ordered twice in different units is reported, not summed", () => {
  const result = calculateConstructionForm(form({ deliveryOrderLines: [oline(), oline({ unit: "ea", orderedQty: "5" })] }));
  assert.deepEqual(result.deliveryReceiving!.issues.map((issue) => issue.kind), ["order-line-unit-conflict"]);
  assert.equal(timber(result).orderedQty, 100);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ deliveryOrders: [] }, /Delivery receiving: enter at least one order before listing lines or dockets/],
    [{ deliveryOrders: [order(), order()] }, /Order 2: PO-1 is listed more than once/],
    [{ deliveryOrders: [order({ orderedOn: "2026-02-30" })] }, /Order 1 ordered date: that is not a real calendar date/],
    [{ deliveryOrderLines: [] }, /Order 1: add at least one order line for PO-1/],
    [{ deliveryOrderLines: [oline({ orderId: "PO-9" })] }, /Order line 1 order: PO-9 is not in the list of orders/],
    [{ deliveryOrderLines: [oline({ orderedQty: "0" })] }, /Order line 1 ordered quantity: enter a value greater than zero/],
    [{ deliveryOrderLines: [oline({ orderedQty: "" })] }, /Order line 1 ordered quantity: enter the value/],
    [{ deliveryOrderLines: [oline({ orderedQty: "1.2345" })] }, /Order line 1 ordered quantity: enter at most 3 decimal places/],
    [{ deliveryOrderLines: [oline({ orderedQty: "-5" })] }, /Order line 1 ordered quantity: enter an explicit decimal value/],
    [{ deliveryOrderLines: [oline({ unit: " " })] }, /Order line 1 unit: enter the identifier/],
    [{ deliveryDockets: [docket(), docket()] }, /Docket 2: D1 is listed more than once/],
    [{ deliveryDocketLines: [] }, /Docket 1: add at least one docket line for D1/],
    [{ deliveryDocketLines: [dline({ docketNumber: "D9" })] }, /Docket line 1 docket: D9 is not in the list of dockets/],
    [{ deliveryDocketLines: [dline({ rejectedQty: "" })] }, /Docket line 1 rejected quantity: enter the value \(0 if none\)/],
    [{ deliveryDocketLines: [dline({ deliveredQty: "10", rejectedQty: "11" })] }, /Docket line 1 rejected quantity: more than the 10 delivered/],
    [{ deliveryDockets: [docket({ receivedBy: "" })] }, /Docket 1 received by: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without delivery fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), deliveryOrders: [createEmptyConstructionDeliveryOrder()], deliveryOrderLines: [createEmptyConstructionDeliveryOrderLine()], deliveryDockets: [createEmptyConstructionDeliveryDocket()], deliveryDocketLines: [createEmptyConstructionDeliveryDocketLine()] };
  assert.equal(calculateConstructionForm(blank).deliveryReceiving, null);
  const { deliveryOrders, deliveryOrderLines, deliveryDockets, deliveryDocketLines, ...older } = createEmptyConstructionForm();
  void deliveryOrders; void deliveryOrderLines; void deliveryDockets; void deliveryDocketLines;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.deliveryOrders, parsed.deliveryOrderLines, parsed.deliveryDockets, parsed.deliveryDocketLines], [[], [], [], []]);
});

test("each delivery issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-order-id", orderId: "PO-1" }), "Order PO-1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "order-line-unit-conflict", orderId: "PO-1", itemCode: "TIMBER-90", firstUnit: "lm", otherUnit: "ea" }), "Order PO-1 lists item TIMBER-90 in lm and again in ea. The second line is not added, because the units cannot be summed.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-docket-number", docketNumber: "D1" }), "Docket D1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "docket-for-unknown-order", docketNumber: "D1", orderId: "PO-9" }), "Docket D1 is for order PO-9, which is not in the list of orders. It is not counted.");
  assert.equal(constructionIssueSentence({ kind: "delivered-before-ordered", docketNumber: "D1", orderId: "PO-1" }), "Docket D1 is dated as delivered before order PO-1 was placed.");
  assert.equal(constructionIssueSentence({ kind: "item-not-on-order", docketNumber: "D1", itemCode: "NAIL-60" }), "Docket D1 lists item NAIL-60, which is not on the order. It is not counted.");
  assert.equal(constructionIssueSentence({ kind: "unit-differs-from-order", docketNumber: "D1", itemCode: "TIMBER-90", orderUnit: "lm", docketUnit: "ea" }), "Docket D1 lists item TIMBER-90 in ea but the order has it in lm. It is not counted and not converted.");
  assert.equal(constructionIssueSentence({ kind: "item-listed-twice-on-docket", docketNumber: "D1", itemCode: "TIMBER-90" }), "Docket D1 lists item TIMBER-90 more than once. Only the first line is counted.");
});
