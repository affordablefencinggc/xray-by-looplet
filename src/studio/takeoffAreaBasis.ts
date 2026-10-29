import { createElement } from "react";
import type { TakeoffAreaBasis, TakeoffMeasurement, TakeoffTotals } from "./takeoffItems.ts";
import { takeoffOverlapDisposition } from "./takeoffOverlapReview.ts";

/**
 * T-05: what the counted areas of one area item rest on. A plan area is a projected net area; a sloped roof surface is a
 * plan area over the cosine of its recorded pitch. Both are square metres, so an item can add them, but they are not the
 * same measure: an item that does is flagged so the person can check it is meant to.
 */
export type ItemAreaBasis = {
  plan: { count: number; areaM2: number };
  sloped: { count: number; areaM2: number };
  /** Plan areas and sloped roof surfaces are both counted in this one item. */
  mixed: boolean;
};

/**
 * The basis of the areas each item counts, for the items that count at least one measured area. An area counts as the
 * item's total does: it has a quantity, and no overlap review holds or excludes it. An area whose basis is not established
 * has no quantity, so it is never counted here.
 */
export function itemAreaBases(totals: Pick<TakeoffTotals, "items" | "overlapPairs" | "overlapIssues">, measurements: readonly TakeoffMeasurement[]): Map<string, ItemAreaBasis> {
  const known = new Set(totals.items.map((total) => total.item.id));
  const out = new Map<string, ItemAreaBasis>();
  for (const measurement of measurements) {
    if (measurement.entityType !== "area" || measurement.quantity === null || !measurement.itemId || !known.has(measurement.itemId)) continue;
    const basis = measurement.areaBasis?.basis;
    if (basis !== "plan" && basis !== "sloped-surface") continue;
    const status = takeoffOverlapDisposition(totals, measurement).status;
    if (status !== "clear" && status !== "reviewed-included") continue;
    const entry = out.get(measurement.itemId) ?? { plan: { count: 0, areaM2: 0 }, sloped: { count: 0, areaM2: 0 }, mixed: false };
    const side = basis === "plan" ? entry.plan : entry.sloped;
    side.count += 1;
    side.areaM2 += measurement.quantity;
    entry.mixed = entry.plan.count > 0 && entry.sloped.count > 0;
    out.set(measurement.itemId, entry);
  }
  return out;
}

/**
 * T-05: the line printed under an area's quantity, saying what the quantity rests on. The same words as the Takeoff items list
 * (TakeoffItemsView's AreaBasisNote): a plan area, a sloped roof surface at its pitch, or why the basis is not established (a warning).
 */
export function areaBasisLine(basis: TakeoffAreaBasis): { kind: TakeoffAreaBasis["basis"]; text: string; warning: boolean } {
  if (basis.basis === "plan") return { kind: "plan", text: "Plan area", warning: false };
  if (basis.basis === "sloped-surface") {
    const pitch = basis.pitchDegrees === null ? "" : ` at ${Number(basis.pitchDegrees.toFixed(2))}° pitch`;
    return { kind: "sloped-surface", text: `Sloped roof surface${pitch}`, warning: false };
  }
  return { kind: "not-established", text: basis.projectedAreaM2 === null ? "Basis not established" : "Roof surface not established: the plan area is not the quantity", warning: true };
}

/** T-05: the basis line under a markup in the list beside the plan, when the markup is an area that states one; otherwise nothing. */
export function MarkupAreaBasis({ markupId, measurements }: { markupId: string; measurements: readonly TakeoffMeasurement[] }) {
  const basis = measurements.find((measurement) => measurement.entityType === "area" && measurement.entityId === markupId)?.areaBasis;
  if (!basis) return null;
  const line = areaBasisLine(basis);
  return createElement("small", { className: `markup-area-basis ${line.warning ? "takeoff-warning" : "takeoff-muted"}`, "data-area-basis": line.kind }, line.text);
}
