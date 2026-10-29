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
  // Why it was refused, as the receiver recorded it. A rejection without a reason is reported.
  rejectionReason: text.optional(),
}).strict().refine((line) => milli(line.rejectedQty) <= milli(line.deliveredQty), { message: "Rejected quantity exceeds delivered quantity.", path: ["rejectedQty"] });

const docketSchema = z.object({
  docketNumber: text,
  orderId: text,
  deliveredOn: calendarDate,
  receivedBy: text,
  lines: z.array(receiptLineSchema).min(1),
}).strict();

const positiveQuantity = quantity.refine((value) => value > 0, "Quantity must be positive.");

// Goods sent back to the supplier after they were accepted (surplus, a fault found later). They reduce what is kept.
const returnSchema = z.object({
  returnNumber: text,
  orderId: text,
  returnedOn: calendarDate,
  lines: z.array(z.object({ itemCode: text, unit: text, returnedQty: positiveQuantity, reason: text }).strict()).min(1),
}).strict();

// A supplier invoice adds to what is invoiced; a credit note takes away from it.
const invoiceSchema = z.object({
  invoiceNumber: text,
  orderId: text,
  invoicedOn: calendarDate,
  kind: z.enum(["invoice", "credit-note"]),
  lines: z.array(z.object({ itemCode: text, unit: text, qty: positiveQuantity }).strict()).min(1),
}).strict();

export const deliveryInputSchema = z.object({
  orders: z.array(z.object({ orderId: text, orderedOn: calendarDate, lines: z.array(orderLineSchema).min(1) }).strict()).min(1),
  dockets: z.array(docketSchema),
  returns: z.array(returnSchema).default([]),
  invoices: z.array(invoiceSchema).default([]),
}).strict();

export type DeliveryIssue =
  | { kind: "duplicate-order-id"; orderId: string }
  | { kind: "order-line-unit-conflict"; orderId: string; itemCode: string; firstUnit: string; otherUnit: string }
  | { kind: "duplicate-docket-number"; docketNumber: string }
  | { kind: "docket-for-unknown-order"; docketNumber: string; orderId: string }
  | { kind: "delivered-before-ordered"; docketNumber: string; orderId: string }
  | { kind: "item-not-on-order"; docketNumber: string; itemCode: string }
  | { kind: "unit-differs-from-order"; docketNumber: string; itemCode: string; orderUnit: string; docketUnit: string }
  | { kind: "item-listed-twice-on-docket"; docketNumber: string; itemCode: string }
  | { kind: "rejection-without-reason"; docketNumber: string; itemCode: string; rejectedQty: number }
  | { kind: "duplicate-return-number"; returnNumber: string }
  | { kind: "return-for-unknown-order"; returnNumber: string; orderId: string }
  | { kind: "return-item-not-on-order"; returnNumber: string; itemCode: string }
  | { kind: "return-unit-differs-from-order"; returnNumber: string; itemCode: string; orderUnit: string; returnUnit: string }
  | { kind: "returned-before-delivered"; returnNumber: string; orderId: string }
  | { kind: "returned-more-than-accepted"; orderId: string; itemCode: string; unit: string; returnedQty: number; acceptedQty: number }
  | { kind: "duplicate-invoice-number"; invoiceNumber: string }
  | { kind: "invoice-for-unknown-order"; invoiceNumber: string; orderId: string }
  | { kind: "invoice-item-not-on-order"; invoiceNumber: string; itemCode: string }
  | { kind: "invoice-unit-differs-from-order"; invoiceNumber: string; itemCode: string; orderUnit: string; invoiceUnit: string }
  | { kind: "credited-more-than-invoiced"; orderId: string; itemCode: string; unit: string; creditedQty: number; invoicedQty: number }
  | { kind: "invoiced-more-than-kept"; orderId: string; itemCode: string; unit: string; invoicedQty: number; keptQty: number };

export type DeliveryRejection = {
  docketNumber: string; orderId: string; itemCode: string; unit: string; rejectedQty: number; reason: string | null; receivedBy: string; deliveredOn: string;
};

/**
 * Compares delivery dockets, returns and supplier invoices with the orders they reference. Accepted is
 * delivered minus rejected and kept is accepted minus returned, summed in exact thousandths. An item is
 * "short" while kept is below ordered, and "over" when kept exceeds ordered; neither is judged acceptable
 * here. Invoiced is invoices minus credit notes, compared with what was kept. A docket line in a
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
  const firstDelivery = new Map<string, string>();
  const rejections: DeliveryRejection[] = [];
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
      if (milli(line.rejectedQty) > 0) {
        if (line.rejectionReason === undefined) issues.push({ kind: "rejection-without-reason", docketNumber: docket.docketNumber, itemCode: line.itemCode, rejectedQty: line.rejectedQty });
        rejections.push({ docketNumber: docket.docketNumber, orderId: docket.orderId, itemCode: line.itemCode, unit: line.unit, rejectedQty: line.rejectedQty, reason: line.rejectionReason ?? null, receivedBy: docket.receivedBy, deliveredOn: docket.deliveredOn });
      }
    }
    received.set(docket.orderId, byItem);
    const earliest = firstDelivery.get(docket.orderId);
    if (earliest === undefined || docket.deliveredOn < earliest) firstDelivery.set(docket.orderId, docket.deliveredOn);
  }

  // Returns and invoices follow the same rules as dockets: a document for an unknown order, an item not on the order or
  // a line in another unit is reported and not counted, and nothing is converted.
  const returned = new Map<string, Map<string, number>>();
  const returnNumbers = new Set<string>();
  for (const entry of parsed.returns) {
    if (returnNumbers.has(entry.returnNumber)) { issues.push({ kind: "duplicate-return-number", returnNumber: entry.returnNumber }); continue; }
    returnNumbers.add(entry.returnNumber);
    const order = orders.get(entry.orderId);
    if (!order) { issues.push({ kind: "return-for-unknown-order", returnNumber: entry.returnNumber, orderId: entry.orderId }); continue; }
    const first = firstDelivery.get(entry.orderId);
    if (first === undefined || entry.returnedOn < first) issues.push({ kind: "returned-before-delivered", returnNumber: entry.returnNumber, orderId: entry.orderId });
    const byItem = returned.get(entry.orderId) ?? new Map<string, number>();
    for (const line of entry.lines) {
      const ordered = order.lines.get(line.itemCode);
      if (!ordered) { issues.push({ kind: "return-item-not-on-order", returnNumber: entry.returnNumber, itemCode: line.itemCode }); continue; }
      if (ordered.unit !== line.unit) { issues.push({ kind: "return-unit-differs-from-order", returnNumber: entry.returnNumber, itemCode: line.itemCode, orderUnit: ordered.unit, returnUnit: line.unit }); continue; }
      byItem.set(line.itemCode, (byItem.get(line.itemCode) ?? 0) + milli(line.returnedQty));
    }
    returned.set(entry.orderId, byItem);
  }

  const invoiced = new Map<string, Map<string, { invoicedMilli: number; creditedMilli: number }>>();
  const invoiceNumbers = new Set<string>();
  for (const entry of parsed.invoices) {
    if (invoiceNumbers.has(entry.invoiceNumber)) { issues.push({ kind: "duplicate-invoice-number", invoiceNumber: entry.invoiceNumber }); continue; }
    invoiceNumbers.add(entry.invoiceNumber);
    const order = orders.get(entry.orderId);
    if (!order) { issues.push({ kind: "invoice-for-unknown-order", invoiceNumber: entry.invoiceNumber, orderId: entry.orderId }); continue; }
    const byItem = invoiced.get(entry.orderId) ?? new Map<string, { invoicedMilli: number; creditedMilli: number }>();
    for (const line of entry.lines) {
      const ordered = order.lines.get(line.itemCode);
      if (!ordered) { issues.push({ kind: "invoice-item-not-on-order", invoiceNumber: entry.invoiceNumber, itemCode: line.itemCode }); continue; }
      if (ordered.unit !== line.unit) { issues.push({ kind: "invoice-unit-differs-from-order", invoiceNumber: entry.invoiceNumber, itemCode: line.itemCode, orderUnit: ordered.unit, invoiceUnit: line.unit }); continue; }
      const running = byItem.get(line.itemCode) ?? { invoicedMilli: 0, creditedMilli: 0 };
      if (entry.kind === "invoice") running.invoicedMilli += milli(line.qty);
      else running.creditedMilli += milli(line.qty);
      byItem.set(line.itemCode, running);
    }
    invoiced.set(entry.orderId, byItem);
  }

  const summary = [...orders.entries()].map(([orderId, order]) => ({
    orderId,
    lines: [...order.lines.entries()].map(([itemCode, line]) => {
      const got = received.get(orderId)?.get(itemCode) ?? { deliveredMilli: 0, rejectedMilli: 0 };
      const acceptedMilli = got.deliveredMilli - got.rejectedMilli;
      const returnedMilli = returned.get(orderId)?.get(itemCode) ?? 0;
      // Kept is what stays on site: accepted minus returned. An impossible negative figure is reported and shown, not clamped.
      const keptMilli = acceptedMilli - returnedMilli;
      if (returnedMilli > acceptedMilli) issues.push({ kind: "returned-more-than-accepted", orderId, itemCode, unit: line.unit, returnedQty: returnedMilli / 1000, acceptedQty: acceptedMilli / 1000 });
      const billed = invoiced.get(orderId)?.get(itemCode) ?? { invoicedMilli: 0, creditedMilli: 0 };
      const invoicedMilli = billed.invoicedMilli - billed.creditedMilli;
      if (billed.creditedMilli > billed.invoicedMilli) issues.push({ kind: "credited-more-than-invoiced", orderId, itemCode, unit: line.unit, creditedQty: billed.creditedMilli / 1000, invoicedQty: billed.invoicedMilli / 1000 });
      const keptForBilling = Math.max(0, keptMilli);
      if (invoicedMilli > keptForBilling) issues.push({ kind: "invoiced-more-than-kept", orderId, itemCode, unit: line.unit, invoicedQty: invoicedMilli / 1000, keptQty: keptMilli / 1000 });
      return {
        itemCode,
        unit: line.unit,
        orderedQty: line.orderedMilli / 1000,
        deliveredQty: got.deliveredMilli / 1000,
        rejectedQty: got.rejectedMilli / 1000,
        acceptedQty: acceptedMilli / 1000,
        returnedQty: returnedMilli / 1000,
        keptQty: keptMilli / 1000,
        outstandingQty: Math.max(0, line.orderedMilli - keptMilli) / 1000,
        position: keptMilli < line.orderedMilli ? ("short" as const) : keptMilli > line.orderedMilli ? ("over" as const) : ("complete" as const),
        invoicedQty: invoicedMilli / 1000,
        uninvoicedQty: Math.max(0, keptMilli - invoicedMilli) / 1000,
        overInvoicedQty: Math.max(0, invoicedMilli - keptForBilling) / 1000,
        invoicePosition: invoicedMilli === keptMilli ? ("matched" as const) : invoicedMilli > keptMilli ? ("over-invoiced" as const) : ("under-invoiced" as const),
      };
    }),
  }));

  return {
    status: "draft-unverified" as const,
    label: DELIVERY_LABEL,
    ruleset: "construction-delivery-receiving-v1" as const,
    orders: summary,
    rejections,
    issues,
  };
}
