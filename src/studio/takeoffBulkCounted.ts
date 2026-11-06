import type { FencingJob } from "./domain.ts";
import { assignMeasurements, previewBulkAssign, type BulkAssignPreview, type MeasurementRef } from "./takeoffBulk.ts";
import { computeTakeoffTotals, listTakeoffMeasurements, pruneAssignments, type ItemTotal, type TakeoffMeasurement, type TakeoffTotals } from "./takeoffItems.ts";

/**
 * T-14: the bulk-assign preview, with item totals taken from the takeoff's own totals.
 *
 * `previewBulkAssign` adds the chosen quantities up. The takeoff does not: two chosen runs that overlap are held for overlap review, a group
 * too large to scan is held whole, and a duplicate the operator excluded is left out. So "Fence 0 m -> 150 m" in the preview could read 50 m on
 * the takeoff after Apply. Here the chosen assignment is applied to a copy of the job, exactly as the store applies it, and the totals the takeoff
 * would show are read from that copy; the item line says in words what is held, excluded or not counted. When nothing is held, excluded or
 * uncounted the item line is exactly the one `previewBulkAssign` gave.
 */
export type CountedPreviewContext = {
  job: FencingJob;
  /** The measurements on the active drawing, as the takeoff screen lists them now. */
  measurements: readonly TakeoffMeasurement[];
  /** The totals the takeoff screen shows now (before the change). */
  totals: TakeoffTotals;
  sourceReady: boolean;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What differs between the item as it is and as it would be, in words; empty when only the quantity changes. */
export function countedNote(before: ItemTotal, after: ItemTotal): string[] {
  const notes: string[] = [];
  const held = after.overlapHeld - before.overlapHeld;
  if (held > 0) notes.push(`${plural(held, "more measurement", "more measurements")} would be held for overlap review and left out of this total until reviewed`);
  if (held < 0) notes.push(`${plural(-held, "fewer measurement", "fewer measurements")} would be held for overlap review`);
  const excluded = after.overlapExcluded - before.overlapExcluded;
  if (excluded > 0) notes.push(`${plural(excluded, "more measurement", "more measurements")} would be left out as duplicates under an earlier review`);
  if (excluded < 0) notes.push(`${plural(-excluded, "fewer measurement", "fewer measurements")} would be left out as duplicates`);
  const uncounted = after.uncounted - before.uncounted;
  if (uncounted > 0) notes.push(`${plural(uncounted, "more measurement", "more measurements")} would be assigned but not counted yet`);
  if (uncounted < 0) notes.push(`${plural(-uncounted, "fewer measurement", "fewer measurements")} would be not counted yet`);
  if (notes.length) notes.push(`it would count ${plural(after.countedMeasurements, "measurement", "measurements")}, now ${before.countedMeasurements}`);
  return notes;
}

export function previewBulkAssignCounted(context: CountedPreviewContext, targets: readonly MeasurementRef[], itemId: string | null): BulkAssignPreview {
  const { job, measurements, totals, sourceReady } = context;
  const base = previewBulkAssign(job.takeoffItems ?? [], measurements, targets, itemId);
  // A refused batch changes nothing, so it has no totals to show: the plain sum would claim, for example, 5.00 m going into an area item.
  if (base.problems.length) return { ...base, itemTotals: [] };
  let after: TakeoffTotals;
  try {
    // The store refuses an empty or doubled choice with these messages; the preview says so before Apply instead of offering it.
    const assignments = assignMeasurements(job.takeoffItems ?? [], job.takeoffAssignments ?? [], targets, itemId);
    const changed: FencingJob = { ...job, takeoffAssignments: assignments };
    const applied: FencingJob = { ...changed, takeoffAssignments: pruneAssignments(changed) };
    after = computeTakeoffTotals(applied, listTakeoffMeasurements(applied, { sourceReady }));
  } catch (error) {
    return { ...base, itemTotals: [], problems: [error instanceof Error ? error.message : "That assignment cannot be applied."] };
  }
  if (!base.itemTotals.length) return base;
  // The same items, in the same order, that previewBulkAssign reports: the one each changed measurement leaves, then the one it joins.
  const ids: string[] = [];
  const touch = (id: string | null | undefined) => { if (id && !ids.includes(id) && (job.takeoffItems ?? []).some((item) => item.id === id)) ids.push(id); };
  targets.forEach((ref, index) => {
    const m = measurements.find((entry) => entry.entityType === ref.entityType && entry.entityId === ref.entityId);
    if (!m || base.rows[index].change === "unchanged") return;
    touch(m.itemId); touch(itemId);
  });
  if (ids.length !== base.itemTotals.length) return base;
  const itemTotals = ids.map((id, index) => {
    const was = totals.items.find((total) => total.item.id === id), will = after.items.find((total) => total.item.id === id);
    if (!was || !will) return base.itemTotals[index];
    const notes = countedNote(was, will);
    return { name: notes.length ? `${base.itemTotals[index].name} (${notes.join("; ")})` : base.itemTotals[index].name, unit: will.unit, before: was.quantity, after: will.quantity };
  });
  return { ...base, itemTotals };
}
