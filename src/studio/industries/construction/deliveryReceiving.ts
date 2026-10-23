import { z } from "zod";

export const DELIVERY_LABEL = "Draft receiving record — compares supplied order and docket quantities, does not inspect goods";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");

// Quantities carry at most three decimals so sums are exact in thousandths, never float drift.
const quantity = z.number().finite().nonnegative().max(1_000_000_000).refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6, "At most three decimals.");
const milli = (value: number) => Math.round(value * 1000);

const orderLineSchema = z.object({ itemCode: text, unit: text, orderedQty: quantity.refine((value) => value > 0, "Ordered quantity must be positive.") }).strict();

const receiptLineSchema = z.object({
  itemCode: text,
  unit: text,
  deliveredQty: quantity,
  // Of the delivered quantity, how much the receiver refused (damaged, wrong item). Never more than delivered.
  rejectedQty: quantity,
}).strict().refine((line) => milli(line.rejectedQty) <= milli(line.deliveredQty), { message: "Rejected quantity exceeds delivered quantity.", path: ["rejectedQty"] });

const docketSchema = z.object({
  docketNumber: text,
  orderId: text,
  deliveredOn: calendarDate,
  receivedBy: text,
  lines: z.array(receiptLineSchema).min(1),
}).strict();

export const deliveryInputSchema = z.object({
  orders: z.array(z.object({ orderId: text, orderedOn: calendarDate, lines: z.array(orderLineSchema).min(1) }).strict()).min(1),
  dockets: z.array(docketSchema),
}).strict();

export type DeliveryIssue =
  | { kind: "duplicate-order-id"; orderId: string }
  | { kind: "order-line-unit-conflict"; orderId: string; itemCode: string; firstUnit: string; otherUnit: string }
  | { kind: "duplicate-docket-number"; docketNumber: string }
  | { kind: "docket-for-unknown-order"; docketNumber: string; orderId: string }
  | { kind: "delivered-before-ordered"; docketNumber: string; orderId: string }
  | { kind: "item-not-on-order"; docketNumber: string; itemCode: string }
  | { kind: "unit-differs-from-order"; docketNumber: string; itemCode: string; orderUnit: string; docketUnit: string }
  | { kind: "item-listed-twice-on-docket"; docketNumber: string; itemCode: string };

/**
 * Compares delivery dockets with the orders they reference. Accepted quantity is delivered minus
 * rejected, summed in exact thousandths. An item is "short" while accepted is below ordered, and
 * "over" when accepted exceeds ordered; neither is judged acceptable here. A docket line in a
 * different unit from the order is reported and not counted, never converted.
 */
export function checkDeliveryReceiving(input: unknown) {
  const parsed = deliveryInputSchema.parse(input);
  const issues: DeliveryIssue[] = [];

  const orders = new Map<string, { orderedOn: string; lines: Map<string, { unit: string; orderedMilli: number }> }>();
  for (const order of parsed.orders) {
    if (orders.has(order.orderId)) {
      issues.push({ kind: "duplicate-order-id", orderId: order.orderId });
      continue;
    }
    const lines = new Map<string, { unit: string; orderedMilli: number }>();
    for (const line of order.lines) {
      const existing = lines.get(line.itemCode);
      // The same item ordered again in another unit is not added to the first line: metres and each cannot be summed.
      if (existing && existing.unit !== line.unit) {
        issues.push({ kind: "order-line-unit-conflict", orderId: order.orderId, itemCode: line.itemCode, firstUnit: existing.unit, otherUnit: line.unit });
        continue;
      }
      lines.set(line.itemCode, { unit: line.unit, orderedMilli: (existing?.orderedMilli ?? 0) + milli(line.orderedQty) });
    }
    orders.set(order.orderId, { orderedOn: order.orderedOn, lines });
  }

  const received = new Map<string, Map<string, { deliveredMilli: number; rejectedMilli: number }>>();
  const docketNumbers = new Set<string>();
  for (const docket of parsed.dockets) {
    if (docketNumbers.has(docket.docketNumber)) {
      issues.push({ kind: "duplicate-docket-number", docketNumber: docket.docketNumber });
      continue;
    }
    docketNumbers.add(docket.docketNumber);
    const order = orders.get(docket.orderId);
    if (!order) {
      issues.push({ kind: "docket-for-unknown-order", docketNumber: docket.docketNumber, orderId: docket.orderId });
      continue;
    }
    if (docket.deliveredOn < order.orderedOn) {
      issues.push({ kind: "delivered-before-ordered", docketNumber: docket.docketNumber, orderId: docket.orderId });
    }
    const byItem = received.get(docket.orderId) ?? new Map();
    const itemsOnDocket = new Set<string>();
    for (const line of docket.lines) {
      if (itemsOnDocket.has(line.itemCode)) {
        issues.push({ kind: "item-listed-twice-on-docket", docketNumber: docket.docketNumber, itemCode: line.itemCode });
        continue;
      }
      itemsOnDocket.add(line.itemCode);
      const ordered = order.lines.get(line.itemCode);
      if (!ordered) {
        issues.push({ kind: "item-not-on-order", docketNumber: docket.docketNumber, itemCode: line.itemCode });
        continue;
      }
      if (ordered.unit !== line.unit) {
        issues.push({ kind: "unit-differs-from-order", docketNumber: docket.docketNumber, itemCode: line.itemCode, orderUnit: ordered.unit, docketUnit: line.unit });
        continue;
      }
      const running = byItem.get(line.itemCode) ?? { deliveredMilli: 0, rejectedMilli: 0 };
      running.deliveredMilli += milli(line.deliveredQty);
      running.rejectedMilli += milli(line.rejectedQty);
      byItem.set(line.itemCode, running);
    }
    received.set(docket.orderId, byItem);
  }

  const summary = [...orders.entries()].map(([orderId, order]) => ({
    orderId,
    lines: [...order.lines.entries()].map(([itemCode, line]) => {
      const got = received.get(orderId)?.get(itemCode) ?? { deliveredMilli: 0, rejectedMilli: 0 };
      const acceptedMilli = got.deliveredMilli - got.rejectedMilli;
      return {
        itemCode,
        unit: line.unit,
        orderedQty: line.orderedMilli / 1000,
        deliveredQty: got.deliveredMilli / 1000,
        rejectedQty: got.rejectedMilli / 1000,
        acceptedQty: acceptedMilli / 1000,
        outstandingQty: Math.max(0, line.orderedMilli - acceptedMilli) / 1000,
        position: acceptedMilli < line.orderedMilli ? ("short" as const) : acceptedMilli > line.orderedMilli ? ("over" as const) : ("complete" as const),
      };
    }),
  }));

  return {
    status: "draft-unverified" as const,
    label: DELIVERY_LABEL,
    ruleset: "construction-delivery-receiving-v1" as const,
    orders: summary,
    issues,
  };
}
