import type { TakeoffAssignment, TakeoffItem } from "./domain.ts";
import { assignMeasurement, type MeasurementEntityType, type TakeoffMeasurement } from "./takeoffItems.ts";

/**
 * T-14: bulk edits over takeoff quantities, and the snapshots that let one undo step put back every item and every assignment a
 * change touched. These are the pure parts; the store records one history step per change and applies it on undo or redo.
 */
export type TakeoffSnapshot = { items: TakeoffItem[]; assignments: TakeoffAssignment[] };
export type MeasurementRef = { entityType: MeasurementEntityType; entityId: string };
export const measurementKey = (ref: MeasurementRef) => `${ref.entityType}:${ref.entityId}`;

export class TakeoffHistoryConflict extends Error {}

/** Assign (or unassign, with null) every chosen measurement in one change. All or nothing: one refusal refuses the batch. */
export function assignMeasurements(items: readonly TakeoffItem[], assignments: readonly TakeoffAssignment[], targets: readonly MeasurementRef[], itemId: string | null): TakeoffAssignment[] {
  if (!targets.length) throw Error("Choose at least one measurement.");
  if (new Set(targets.map(measurementKey)).size !== targets.length) throw Error("A measurement is chosen twice.");
  return targets.reduce<TakeoffAssignment[]>((current, target) => assignMeasurement(items, current, target.entityType, target.entityId, itemId), [...assignments]);
}

export type BulkAssignRow = { key: string; label: string; unit: string; quantity: number | null; from: string | null; to: string | null; change: "assign" | "move" | "unassign" | "unchanged" };
export type ItemTotalChange = { name: string; unit: string; before: number; after: number };
export type BulkAssignPreview = { rows: BulkAssignRow[]; itemTotals: ItemTotalChange[]; changed: number; problems: string[] };

/** What a bulk assignment would change: every measurement with its item before and after, and every item total that moves. Nothing is
 * changed by previewing. A measurement that cannot be counted yet moves with its assignment but adds nothing to a total. */
export function previewBulkAssign(items: readonly TakeoffItem[], measurements: readonly TakeoffMeasurement[], targets: readonly MeasurementRef[], itemId: string | null): BulkAssignPreview {
  const target = itemId === null ? null : items.find(item => item.id === itemId) ?? null;
  const name = (id: string | null | undefined) => (id ? items.find(item => item.id === id)?.name : null) ?? null;
  const problems: string[] = [];
  if (itemId !== null && !target) problems.push("That takeoff item no longer exists.");
  const rows = targets.map((ref): BulkAssignRow => {
    const m = measurements.find(entry => entry.entityType === ref.entityType && entry.entityId === ref.entityId);
    if (!m) { problems.push(`${measurementKey(ref)} is no longer on this drawing.`); return { key: measurementKey(ref), label: measurementKey(ref), unit: "", quantity: null, from: null, to: null, change: "unchanged" }; }
    if (target && target.kind !== m.kind) problems.push(`"${target.name}" measures ${target.kind}, so it cannot take ${m.label}.`);
    const from = m.itemId ?? null, to = target?.id ?? null;
    const change = from === to ? "unchanged" : from === null ? "assign" : to === null ? "unassign" : "move";
    return { key: measurementKey(ref), label: m.label, unit: m.unit, quantity: m.quantity, from: name(from), to: name(to), change };
  });
  const totals = new Map<string, ItemTotalChange>();
  const touch = (id: string | null, unit: string) => {
    if (!id) return null;
    const item = items.find(entry => entry.id === id);
    if (!item) return null;
    if (!totals.has(id)) {
      const before = measurements.filter(entry => entry.itemId === id).reduce((sum, entry) => sum + (entry.quantity ?? 0), 0);
      totals.set(id, { name: item.name, unit, before, after: before });
    }
    return totals.get(id)!;
  };
  targets.forEach((ref, index) => {
    const row = rows[index], m = measurements.find(entry => entry.entityType === ref.entityType && entry.entityId === ref.entityId);
    if (!m || row.change === "unchanged") return;
    const amount = m.quantity ?? 0;
    const from = touch(m.itemId ?? null, m.unit), to = touch(target?.id ?? null, m.unit);
    if (from) from.after -= amount;
    if (to) to.after += amount;
  });
  return { rows, itemTotals: [...totals.values()], changed: rows.filter(row => row.change !== "unchanged").length, problems };
}

export type BulkClassifyRow = { itemId: string; name: string; from: string; to: string; changed: boolean };
/** What classifying several items at once would change, item by item. */
export function previewBulkClassify(items: readonly TakeoffItem[], itemIds: readonly string[], to: { nodeKey: string; path: string } | null): { rows: BulkClassifyRow[]; changed: number; problems: string[] } {
  const problems: string[] = [];
  if (!itemIds.length) problems.push("Choose at least one item.");
  const rows = itemIds.map((id) => {
    const item = items.find(entry => entry.id === id);
    if (!item) { problems.push("A chosen item no longer exists."); return { itemId: id, name: id, from: "", to: "", changed: false }; }
    const from = item.classification?.pathAtBinding ?? "Not classified", next = to?.path ?? "Not classified";
    return { itemId: id, name: item.name, from, to: next, changed: (item.classification?.nodeKey ?? null) !== (to?.nodeKey ?? null) };
  });
  return { rows, changed: rows.filter(row => row.changed).length, problems };
}

/**
 * Move the takeoff from snapshot `from` to snapshot `to`, applying only what the step changed. An item or an assignment that was changed
 * again after the step is a conflict (the step cannot be reversed safely); anything the step did not touch keeps its current value.
 */
export function mergeTakeoff(current: TakeoffSnapshot, from: TakeoffSnapshot, to: TakeoffSnapshot): TakeoffSnapshot {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  function merge<T extends object>(now: readonly T[], before: readonly T[], after: readonly T[], keyOf: (value: T) => string, what: string): T[] {
    const fromMap = new Map(before.map(value => [keyOf(value), value])), toMap = new Map(after.map(value => [keyOf(value), value]));
    const nowMap = new Map(now.map(value => [keyOf(value), value]));
    const out = new Map(nowMap);
    for (const [key, value] of fromMap) {
      if (toMap.has(key)) continue;
      const present = nowMap.get(key);
      if (present !== undefined && !same(present, value)) throw new TakeoffHistoryConflict(`This ${what} was changed after that step, so the step can no longer be reversed safely.`);
      out.delete(key);
    }
    for (const [key, value] of toMap) {
      const was = fromMap.get(key);
      if (was === undefined) {
        const present = nowMap.get(key);
        if (present !== undefined && !same(present, value)) throw new TakeoffHistoryConflict(`This ${what} was changed after that step, so the step can no longer be reversed safely.`);
        out.set(key, value); continue;
      }
      if (same(was, value)) continue;
      const present = nowMap.get(key);
      if (present === undefined) continue;
      if (!same(present, was)) throw new TakeoffHistoryConflict(`This ${what} was changed after that step, so the step can no longer be reversed safely.`);
      out.set(key, value);
    }
    // Keep the order the target snapshot had, then anything that arrived since.
    const ordered = after.map(keyOf).filter(key => out.has(key)).map(key => out.get(key)!);
    const placed = new Set(after.map(keyOf));
    for (const [key, value] of out) if (!placed.has(key)) ordered.push(value);
    return ordered;
  }
  return {
    items: merge(current.items, from.items, to.items, item => item.id, "takeoff item"),
    assignments: merge(current.assignments, from.assignments, to.assignments, measurementKey, "measurement's item assignment"),
  };
}
