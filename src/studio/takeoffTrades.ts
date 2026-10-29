import type { TakeoffItem } from "./domain.ts";
import { TakeoffItemError, type ItemTotal, type MeasurementUnit, type TakeoffMeasurement } from "./takeoffItems.ts";

/**
 * T-06: trade and work package on a takeoff item.
 *
 * Each item may name one trade (who does the work, for example Carpentry) and one work package (how the work is let, for
 * example "WP-2 Roof"). The two are separate: a package can hold several trades and a trade can run across packages. Both
 * are names the estimator types; a name typed in another case or with extra spaces joins the one already in use, so one
 * group never splits into two spellings. The cost-code hierarchy is T-15 (takeoffClassification.ts); this is not a second
 * copy of it.
 *
 * A measurement belongs to one item (takeoffItems.ts keys assignments by measurement), and an item is in exactly one trade
 * row and one work package row (its own, or "No trade"/"No work package"). Reclassifying changes only the item's field, so
 * its whole quantity moves from one row to another and no measurement is copied, dropped or measured again. The breakdown
 * checks this every time it is built: the rows add up to the item totals unit by unit, and the counted measurements match.
 */
export type GroupField = "trade" | "workPackage";
export const GROUP_NOUN: Record<GroupField, string> = { trade: "trade", workPackage: "work package" };
export const NO_GROUP: Record<GroupField, string> = { trade: "No trade", workPackage: "No work package" };
export type ReclassifyChange = { field: GroupField; to: string | null };
export type UnitQuantity = { unit: MeasurementUnit; quantity: number };

const UNIT_ORDER: readonly MeasurementUnit[] = ["m", "m²", "ea"];
const byUnit = (a: UnitQuantity, b: UnitQuantity) => UNIT_ORDER.indexOf(a.unit) - UNIT_ORDER.indexOf(b.unit);
const keyOf = (name: string) => name.toLowerCase();
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }) || a.localeCompare(b);

/** A typed trade or work package name: spaces trimmed and collapsed, blank meaning none. */
export function readGroupName(text: string): string | null {
  const name = text.replace(/\s+/g, " ").trim();
  if (!name) return null;
  if (/[\u0000-\u001f\u007f]/.test(name)) throw new TakeoffItemError("A trade or work package name cannot contain control characters.");
  if (name.length > 120) throw new TakeoffItemError("Trade and work package names are limited to 120 characters.");
  return name;
}

/** The value to store: the spelling already used by another item when the name matches it apart from case, else the name as typed.
 * Items in `ignore` are the ones being changed, so renaming a whole group may change its case. */
export function groupValue(items: readonly TakeoffItem[], field: GroupField, text: string, ignore: ReadonlySet<string>): string | null {
  const name = readGroupName(text);
  if (name === null) return null;
  const match = items.find((item) => !ignore.has(item.id) && item[field] !== undefined && keyOf(item[field]!) === keyOf(name));
  return match ? match[field]! : name;
}

/** The names in use, one spelling each, in reading order. */
export function groupNames(items: readonly TakeoffItem[], field: GroupField): string[] {
  const seen = new Map<string, string>();
  for (const item of items) { const value = item[field]; if (value !== undefined && !seen.has(keyOf(value))) seen.set(keyOf(value), value); }
  return [...seen.values()].sort(byName);
}

/** Set (or, with null, clear) the trade or work package of the chosen items. All or nothing; every other field is left as it was. */
export function reclassifyItems(items: readonly TakeoffItem[], itemIds: readonly string[], change: ReclassifyChange): TakeoffItem[] {
  if (!itemIds.length) throw new TakeoffItemError("Choose at least one item.");
  if (new Set(itemIds).size !== itemIds.length) throw new TakeoffItemError("An item is chosen twice.");
  if (itemIds.some((id) => !items.some((item) => item.id === id))) throw new TakeoffItemError("A chosen takeoff item no longer exists.");
  const chosen = new Set(itemIds);
  const value = groupValue(items, change.field, change.to ?? "", chosen);
  return items.map((item) => {
    if (!chosen.has(item.id)) return item;
    const next: TakeoffItem = { ...item };
    if (value === null) delete next[change.field]; else next[change.field] = value;
    return next;
  });
}

export type GroupRow = {
  /** Lower-case name; "" for the row of items that have none. */
  key: string;
  /** The name as stored, or null for the row of items that have none. */
  name: string | null;
  itemIds: string[];
  itemNames: string[];
  /** Measurements counted in the item totals of this row's items. */
  countedMeasurements: number;
  quantities: UnitQuantity[];
};
export type GroupBreakdown = {
  field: GroupField;
  /** One row per name in use, in reading order. */
  groups: GroupRow[];
  /** The items with no trade (or no work package). */
  none: GroupRow;
  /** What all rows add up to, unit by unit. */
  total: UnitQuantity[];
  /** What the item totals add up to, unit by unit; equal to `total` when balanced. */
  itemTotal: UnitQuantity[];
  countedMeasurements: number;
  itemCountedMeasurements: number;
  /** Every item in exactly one row, and the rows add up to the item totals and their counted measurements. */
  balanced: boolean;
  /** Counted measurements that belong to no item, so to no trade or package either. */
  unassigned: { measurements: number; quantities: UnitQuantity[] };
};

function addTo(list: UnitQuantity[], unit: MeasurementUnit, quantity: number) {
  const row = list.find((entry) => entry.unit === unit);
  if (row) row.quantity += quantity; else list.push({ unit, quantity });
  list.sort(byUnit);
}
const emptyRow = (key: string, name: string | null): GroupRow => ({ key, name, itemIds: [], itemNames: [], countedMeasurements: 0, quantities: [] });

/** Totals by trade or by work package, built from the item totals (so overlap holds and exclusions are already applied). */
export function groupBreakdown(totals: { items: readonly ItemTotal[]; unassigned: readonly TakeoffMeasurement[] }, field: GroupField): GroupBreakdown {
  const rows = new Map<string, GroupRow>();
  const none = emptyRow("", null);
  const itemTotal: UnitQuantity[] = [];
  let itemCountedMeasurements = 0;
  for (const total of totals.items) {
    const value = total.item[field];
    const row = value === undefined ? none : rows.get(keyOf(value)) ?? rows.set(keyOf(value), emptyRow(keyOf(value), value)).get(keyOf(value))!;
    row.itemIds.push(total.item.id);
    row.itemNames.push(total.item.name);
    row.countedMeasurements += total.countedMeasurements;
    addTo(row.quantities, total.unit, total.quantity);
    addTo(itemTotal, total.unit, total.quantity);
    itemCountedMeasurements += total.countedMeasurements;
  }
  const groups = [...rows.values()].sort((a, b) => byName(a.name!, b.name!));
  const all = [...groups, none];
  const total: UnitQuantity[] = [];
  for (const row of all) for (const entry of row.quantities) addTo(total, entry.unit, entry.quantity);
  const countedMeasurements = all.reduce((sum, row) => sum + row.countedMeasurements, 0);
  const placed = all.flatMap((row) => row.itemIds);
  const balanced = placed.length === totals.items.length && new Set(placed).size === placed.length
    && countedMeasurements === itemCountedMeasurements
    && total.length === itemTotal.length && total.every((entry, index) => entry.unit === itemTotal[index].unit && Math.abs(entry.quantity - itemTotal[index].quantity) <= 1e-9 * Math.max(1, Math.abs(entry.quantity)));
  const unassignedQuantities: UnitQuantity[] = [];
  let unassignedCount = 0;
  for (const measurement of totals.unassigned) {
    if (measurement.quantity === null) continue;
    unassignedCount += 1;
    addTo(unassignedQuantities, measurement.unit, measurement.quantity);
  }
  return { field, groups, none, total, itemTotal, countedMeasurements, itemCountedMeasurements, balanced, unassigned: { measurements: unassignedCount, quantities: unassignedQuantities } };
}

export type ReclassifyRow = { itemId: string; name: string; from: string | null; to: string | null; unit: MeasurementUnit; quantity: number; changed: boolean };
export type ReclassifyPreview = {
  rows: ReclassifyRow[];
  /** Each row whose items or quantity would change, before and after; name null is the row of items with none. */
  groupTotals: { name: string | null; before: UnitQuantity[]; after: UnitQuantity[] }[];
  /** The whole, which a reclassification never changes, and the counted measurements, which it never changes either. */
  overall: { before: UnitQuantity[]; after: UnitQuantity[]; measurementsBefore: number; measurementsAfter: number };
  changed: number;
  problems: string[];
};

/** What moving the chosen items to another trade or work package would change. Nothing is changed by previewing. */
export function previewReclassify(totals: { items: readonly ItemTotal[]; unassigned: readonly TakeoffMeasurement[] }, itemIds: readonly string[], change: ReclassifyChange): ReclassifyPreview {
  const items = totals.items.map((total) => total.item);
  const before = groupBreakdown(totals, change.field);
  let nextItems: TakeoffItem[];
  try { nextItems = reclassifyItems(items, itemIds, change); } catch (error) {
    return { rows: [], groupTotals: [], overall: { before: before.total, after: before.total, measurementsBefore: before.countedMeasurements, measurementsAfter: before.countedMeasurements }, changed: 0,
      problems: [error instanceof Error ? error.message : "That change could not be previewed."] };
  }
  const nextById = new Map(nextItems.map((item) => [item.id, item]));
  const after = groupBreakdown({ items: totals.items.map((total) => ({ ...total, item: nextById.get(total.item.id)! })), unassigned: totals.unassigned }, change.field);
  const rows = itemIds.map((id): ReclassifyRow => {
    const total = totals.items.find((entry) => entry.item.id === id)!;
    const from = total.item[change.field] ?? null, to = nextById.get(id)![change.field] ?? null;
    return { itemId: id, name: total.item.name, from, to, unit: total.unit, quantity: total.quantity, changed: from !== to };
  });
  const sameRow = (a: GroupRow | undefined, b: GroupRow | undefined) => JSON.stringify([a?.itemIds ?? [], a?.quantities ?? []]) === JSON.stringify([b?.itemIds ?? [], b?.quantities ?? []]);
  const named = (b: GroupBreakdown, name: string) => b.groups.find((row) => row.name === name);
  const names = [...new Set([...before.groups, ...after.groups].map((row) => row.name!))].sort(byName);
  const groupTotals: ReclassifyPreview["groupTotals"] = names
    .filter((name) => !sameRow(named(before, name), named(after, name)))
    .map((name) => ({ name, before: named(before, name)?.quantities ?? [], after: named(after, name)?.quantities ?? [] }));
  if (!sameRow(before.none, after.none)) groupTotals.push({ name: null, before: before.none.quantities, after: after.none.quantities });
  return {
    rows, groupTotals,
    overall: { before: before.total, after: after.total, measurementsBefore: before.countedMeasurements, measurementsAfter: after.countedMeasurements },
    changed: rows.filter((row) => row.changed).length, problems: [],
  };
}
