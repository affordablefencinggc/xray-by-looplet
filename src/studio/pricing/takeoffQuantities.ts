import { priceBookLibrarySchema, type PriceBookLibrary, type TakeoffLink } from "./priceBooks.ts";
import type { ItemTotal, MeasurementUnit, TakeoffMeasurement, TakeoffTotals } from "../takeoffItems.ts";

/**
 * Walk 37 L2 and walk 42 L1: a priced line can start from what the takeoff measured, and remembers where its quantity came from.
 * When the takeoff item changes (a run is lengthened, a measurement is reassigned) the priced line and any quote made from it must not keep
 * the old figure without a word: the line says what the takeoff now reads, one click brings it up to date, and a quote is refused until then.
 */
export type TakeoffQuantityUnit = "m" | "m2" | "each";
/** A takeoff item the person can price: its counted quantity in the unit a rate is written in. */
export type TakeoffQuantityOffer = { itemId: string; label: string; unit: TakeoffQuantityUnit; quantity: string; basis: string };
export type { TakeoffLink };
export type TakeoffLineState =
  | { state: "current" }
  | { state: "changed"; label: string; unit: string; was: string; now: string }
  | { state: "missing"; label: string }
  /** A line that follows the 3D model while the model is not open: nothing can be said about it, so it is neither current nor out of date. */
  | { state: "unchecked"; label: string };

const unitOf = (unit: MeasurementUnit): TakeoffQuantityUnit => unit === "m" ? "m" : unit === "m²" ? "m2" : "each";
/** The takeoff's own precision (two decimals, no trailing zeros), so the figure offered is the figure the person sees in the takeoff; counts are whole. Never exponent notation, never float noise. */
export function formatQuantity(value: number, unit: TakeoffQuantityUnit = "m"): string {
  if (unit === "each") return String(Math.round(value));
  return String(Number(value.toFixed(2)));
}
const sameQuantity = (a: string, b: string) => Math.abs(Number(a) - Number(b)) < 5e-7;

function offerFor(total: ItemTotal): TakeoffQuantityOffer | null {
  const unit = unitOf(total.unit);
  const quantity = total.item.wastePercent > 0 ? total.orderQuantity : total.quantity;
  if (!(quantity > 0) || !Number.isFinite(quantity)) return null;
  const notes = [total.item.wastePercent > 0 ? `measured ${formatQuantity(total.quantity, unit)} plus ${total.item.wastePercent}% allowance` : "as measured"];
  if (total.overlapHeld > 0) notes.push(`${total.overlapHeld} measurement${total.overlapHeld === 1 ? " is" : "s are"} held for overlap review`);
  if (total.uncounted > 0) notes.push(`${total.uncounted} not countable yet`);
  return { itemId: total.item.id, label: total.item.name, unit, quantity: formatQuantity(quantity, unit), basis: notes.join("; ") };
}
/** A counted measurement that is not in any takeoff item yet, so a builder who has only traced a run can still price it (walk 45 L2). */
function measurementOffer(measurement: TakeoffMeasurement): TakeoffQuantityOffer | null {
  if (measurement.quantity === null || !(measurement.quantity > 0) || !Number.isFinite(measurement.quantity)) return null;
  const unit = unitOf(measurement.unit);
  return { itemId: MEASUREMENT_PREFIX + measurement.entityType + ":" + measurement.entityId, label: measurement.label, unit, quantity: formatQuantity(measurement.quantity, unit), basis: "measured, not in a takeoff item yet" };
}
export const MEASUREMENT_PREFIX = "measurement:";
export const isMeasurementLink = (itemId: string) => itemId.startsWith(MEASUREMENT_PREFIX);

/** Walk 37 L1: the automatic trace's wall runs, offered as one quantity so a builder who has only a PDF plan does not trace every wall again by hand. */
export const MODEL_WALLS_ID = "model:walls";
export const isModelLink = (itemId: string) => itemId.startsWith("model:");
/** The trace labels each wall run with its length ("16933 mm wall"); that is the figure the 3D model shows. */
export function wallRunLengthMm(label: string): number | null {
  const match = /^(\d{1,6}(?:\.\d{1,3})?) mm wall$/.exec(label.trim());
  const value = match ? Number(match[1]) : Number.NaN;
  return Number.isFinite(value) && value > 0 ? value : null;
}
/**
 * The wall runs of the automatic-trace 3D model of the active drawing as one offer in metres, or none: only the plan-trace model carries wall runs,
 * and a run whose label has no length is named in the basis and left out of the sum, never guessed.
 */
export function modelWallOffers(model: { kind: string; parts: readonly { type: string; label: string }[] } | null | undefined): TakeoffQuantityOffer[] {
  if (!model || model.kind !== "plan-trace") return [];
  const walls = model.parts.filter(part => part.type === "wall");
  const lengths = walls.map(part => wallRunLengthMm(part.label)).filter((length): length is number => length !== null);
  const total = lengths.reduce((sum, length) => sum + length, 0) / 1000;
  if (!(total > 0)) return [];
  const left = walls.length - lengths.length;
  const basis = `${lengths.length} wall run${lengths.length === 1 ? "" : "s"} read from the automatic trace; run lengths only, no height, thickness, openings or allowance${left ? `; ${left} without a length left out` : ""}`;
  return [{ itemId: MODEL_WALLS_ID, label: "Walls (3D model)", unit: "m", quantity: formatQuantity(total, "m"), basis }];
}
/**
 * What can be priced from the takeoff: the items that have a counted quantity (in the order the takeoff lists them; an item with nothing counted is not offered),
 * then the counted measurements that are in no item yet. A measurement that is later put in an item stops being offered on its own and its line says so.
 */
export function takeoffQuantityOffers(totals: TakeoffTotals): TakeoffQuantityOffer[] {
  return [
    ...totals.items.map(offerFor).filter((offer): offer is TakeoffQuantityOffer => offer !== null),
    ...totals.unassigned.map(measurementOffer).filter((offer): offer is TakeoffQuantityOffer => offer !== null),
  ];
}

/** Whether the quantity a line was priced at still matches its takeoff item. A line with no link has no state. */
export function takeoffLineState(link: TakeoffLink | undefined, offers: readonly TakeoffQuantityOffer[]): TakeoffLineState | null {
  if (!link) return null;
  const offer = offers.find(candidate => candidate.itemId === link.itemId);
  if (!offer) return isModelLink(link.itemId) ? { state: "unchecked", label: link.label } : { state: "missing", label: link.label };
  if (offer.unit !== link.unit || !sameQuantity(offer.quantity, link.quantity)) return { state: "changed", label: offer.label, unit: offer.unit, was: link.quantity, now: offer.quantity };
  return { state: "current" };
}
/** Every linked line whose takeoff quantity has moved or gone, for the strip and for refusing a quote. */
export function staleTakeoffLines(library: PriceBookLibrary, offers: readonly TakeoffQuantityOffer[]): { lineId: string; state: Extract<TakeoffLineState, { state: "changed" | "missing" }> }[] {
  const stale: { lineId: string; state: Extract<TakeoffLineState, { state: "changed" | "missing" }> }[] = [];
  for (const line of library.worksheet) {
    const state = takeoffLineState(line.takeoff, offers);
    if (state && (state.state === "changed" || state.state === "missing")) stale.push({ lineId: line.id, state });
  }
  return stale;
}
/** The plain refusal sentence for a quote made while linked lines are out of date, or null. */
export function staleQuoteProblem(library: PriceBookLibrary, offers: readonly TakeoffQuantityOffer[] | null | undefined): string | null {
  if (!offers) return null;
  const stale = staleTakeoffLines(library, offers);
  if (!stale.length) return null;
  const names = [...new Set(stale.map(entry => entry.state.label))].join(", ");
  const fromModel = stale.map(entry => isModelLink(library.worksheet.find(line => line.id === entry.lineId)?.takeoff?.itemId ?? ""));
  const what = fromModel.every(Boolean) ? "3D model" : fromModel.some(Boolean) ? "takeoff or the 3D model" : "takeoff";
  return `The ${what} changed after ${stale.length === 1 ? "this line was" : "these lines were"} priced (${names}). Open Estimate > Priced worksheet and update ${stale.length === 1 ? "it" : "them"} to ${what === "takeoff" ? "the takeoff quantity" : what === "3D model" ? "the 3D model quantity" : "the current quantity"}, then prepare the quote.`;
}

/** Brings one linked line up to the takeoff quantity: a single library revision, the line keeps its rate. */
export function updateLineFromTakeoff(library: PriceBookLibrary, lineId: string, offers: readonly TakeoffQuantityOffer[]): PriceBookLibrary {
  const line = library.worksheet.find(candidate => candidate.id === lineId);
  if (!line?.takeoff) throw Error("This line is not linked to a takeoff item.");
  const offer = offers.find(candidate => candidate.itemId === line.takeoff!.itemId);
  if (!offer && isModelLink(line.takeoff.itemId)) throw Error("The 3D model is not open for this drawing, so there is no wall length to update to. Open Visualise and try again, or keep the quantity.");
  if (!offer) throw Error(`The takeoff no longer has a counted quantity for ${line.takeoff.label}${isMeasurementLink(line.takeoff.itemId) ? " on its own (it may now be inside an item)" : ""}, so there is nothing to update to. Keep the quantity, or remove the link.`);
  return priceBookLibrarySchema.parse({ ...library, revision: library.revision + 1,
    worksheet: library.worksheet.map(candidate => candidate.id === lineId ? { ...candidate, quantity: offer.quantity, takeoff: { itemId: offer.itemId, label: offer.label, unit: offer.unit, quantity: offer.quantity } } : candidate) });
}
/** Drops the link and keeps the quantity as typed: the person says this line no longer follows the takeoff. */
export function unlinkTakeoffLine(library: PriceBookLibrary, lineId: string): PriceBookLibrary {
  if (!library.worksheet.find(candidate => candidate.id === lineId)?.takeoff) throw Error("This line is not linked to a takeoff item.");
  return priceBookLibrarySchema.parse({ ...library, revision: library.revision + 1,
    worksheet: library.worksheet.map(candidate => { if (candidate.id !== lineId) return candidate; const { takeoff: _gone, ...rest } = candidate; void _gone; return rest; }) });
}
/** The link to record for a line added with this quantity: only when the quantity is the takeoff's own, otherwise the person typed their own figure. */
export function linkFor(offer: TakeoffQuantityOffer | undefined, quantity: string): TakeoffLink | undefined {
  if (!offer || !sameQuantity(offer.quantity, quantity)) return undefined;
  return { itemId: offer.itemId, label: offer.label, unit: offer.unit, quantity: offer.quantity };
}
