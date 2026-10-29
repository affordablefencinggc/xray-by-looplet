import type { Markup } from "./store.ts";
import type { TakeoffMeasurement } from "./takeoffItems.ts";
import { formatArea, formatLength, useUnitSystem } from "./units.ts";

export type MarkupMeasuredQuantity = Pick<TakeoffMeasurement, "entityType" | "entityId" | "quantity">;

/** Match a displayed annotation to its own entity kind before using its measured quantity. */
export function markupQuantityMeasurements(
  markup: Pick<Markup, "id" | "kind">,
  measurements: readonly MarkupMeasuredQuantity[],
): { lengthQuantity: number | null; countQuantity: number | null } {
  const entityType = markup.kind === "length" ? "run"
    : markup.kind === "sketch" ? "sketch"
      : markup.kind === "count" ? "gate"
        : markup.kind === "marker" ? "marker"
          : null;
  const quantity = entityType
    ? measurements.find((entry) => entry.entityType === entityType && entry.entityId === markup.id)?.quantity ?? null
    : null;
  return {
    lengthQuantity: entityType === "run" || entityType === "sketch" ? quantity : null,
    countQuantity: entityType === "gate" || entityType === "marker" ? quantity : null,
  };
}

/** Render a markup's displayed quantity without treating its stored scalar as proof. */
export function MarkupQuantity({
  markup,
  sourceReady,
  lengthQuantity,
  areaQuantity,
  countQuantity,
}: {
  markup: Markup;
  sourceReady: boolean;
  lengthQuantity: number | null;
  areaQuantity: number | null;
  countQuantity: number | null;
}) {
  const units = useUnitSystem();
  if (markup.kind === "sketch" || markup.kind === "length") {
    return !sourceReady || lengthQuantity == null ? "Unverified length" : formatLength(lengthQuantity, units);
  }
  if (markup.kind === "area") {
    return areaQuantity == null ? "Unverified area" : formatArea(areaQuantity, units);
  }
  if (markup.kind === "count" || markup.kind === "marker") {
    return countQuantity == null ? "Unverified count" : `${countQuantity.toFixed(0)} ea`;
  }
  if (markup.unit === "m") return formatLength(markup.value, units);
  if (markup.unit === "m²") return formatArea(markup.value, units);
  return `${markup.value.toFixed(markup.kind === "angle" ? 1 : 2)} ${markup.unit}`;
}
