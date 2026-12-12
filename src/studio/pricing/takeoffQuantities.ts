import { priceBookLibrarySchema, type PriceBookLibrary, type TakeoffLink } from "./priceBooks.ts";
import type { DrawingEvidence } from "./quoteRecord.ts";
import type { ItemTotal, MeasurementUnit, TakeoffMeasurement, TakeoffTotals } from "../takeoffItems.ts";

/**
 * Walk 37 L2 and walk 42 L1: a priced line can start from what the takeoff measured, and remembers where its quantity came from.
 * When the takeoff item changes (a run is lengthened, a measurement is reassigned) the priced line and any quote made from it must not keep
 * the old figure without a word: the line says what the takeoff now reads, one click brings it up to date, and a quote is refused until then.
 */
export type TakeoffQuantityUnit = "m" | "m2" | "each";
/** A takeoff item the person can price: its counted quantity in the unit a rate is written in. */
export type TakeoffQuantityOffer = { itemId: string; label: string; unit: TakeoffQuantityUnit; quantity: string; basis: string; drawing?: DrawingEvidence; drawingIssue?: string };
export type { TakeoffLink };
export type TakeoffLineState =
  | { state: "current" }
  | { state: "changed"; label: string; unit: string; was: string; now: string }
  /** `held`: the item is still in the takeoff, but this many of its measurements are held for overlap review, so its quantity is withheld. */
  | { state: "missing"; label: string; held?: number }
  /** A line that follows the 3D model while the model is not open: nothing can be said about it, so it is neither current nor out of date. */
  | { state: "unchecked"; label: string };

const unitOf = (unit: MeasurementUnit): TakeoffQuantityUnit => unit === "m" ? "m" : unit === "m²" ? "m2" : "each";
/** The takeoff's own precision (two decimals, no trailing zeros), so the figure offered is the figure the person sees in the takeoff; counts are whole. Never exponent notation, never float noise. */
export function formatQuantity(value: number, unit: TakeoffQuantityUnit = "m"): string {
  if (unit === "each") return String(Math.round(value));
  return String(Number(value.toFixed(2)));
}
const sameQuantity = (a: string, b: string) => Math.abs(Number(a) - Number(b)) < 5e-7;

/**
 * Chief's decision (2026-10-30, after T-08): a quote must never carry a quantity the takeoff itself withholds. An item with any measurement
 * held for overlap review (or by an incomplete overlap scan) is not offered for pricing until the review is done. The offers carry the held
 * items aside, so a line already priced from one reads as missing and names the hold, and the quote refuses naming the item and the hold.
 */
const HELD = Symbol("takeoff items held for overlap review");
type HeldItem = { label: string; held: number };
type OffersWithHolds = TakeoffQuantityOffer[] & { [HELD]?: ReadonlyMap<string, HeldItem> };
const heldItems = (offers: readonly TakeoffQuantityOffer[]): ReadonlyMap<string, HeldItem> => (offers as OffersWithHolds)[HELD] ?? new Map();
const withHolds = (offers: TakeoffQuantityOffer[], held: ReadonlyMap<string, HeldItem>): TakeoffQuantityOffer[] => {
  if (held.size > 0) Object.defineProperty(offers, HELD, { value: held, enumerable: false });
  return offers;
};
const heldWords = (held: number) => `${held} measurement${held === 1 ? " is" : "s are"} held for overlap review`;

function offerFor(total: ItemTotal): TakeoffQuantityOffer | null {
  if (total.overlapHeld > 0) return null;
  const unit = unitOf(total.unit);
  const quantity = total.item.wastePercent > 0 ? total.orderQuantity : total.quantity;
  if (!(quantity > 0) || !Number.isFinite(quantity)) return null;
  const notes = [total.item.wastePercent > 0 ? `measured ${formatQuantity(total.quantity, unit)} plus ${total.item.wastePercent}% allowance` : "as measured"];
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
  const held = new Map(totals.items.filter(total => total.overlapHeld > 0).map(total => [total.item.id, { label: total.item.name, held: total.overlapHeld }] as const));
  return withHolds([
    ...totals.items.map(offerFor).filter((offer): offer is TakeoffQuantityOffer => offer !== null),
    ...totals.unassigned.map(measurementOffer).filter((offer): offer is TakeoffQuantityOffer => offer !== null),
  ], held);
}
/** The takeoff's offers with the 3D model's wall offers after them, keeping the items the takeoff withholds for overlap review. */
export function withModelWallOffers(offers: readonly TakeoffQuantityOffer[], model: Parameters<typeof modelWallOffers>[0]): TakeoffQuantityOffer[] {
  return withHolds([...offers, ...modelWallOffers(model)], heldItems(offers));
}

/** Whether the quantity a line was priced at still matches its takeoff item. A line with no link has no state. */
export function takeoffLineState(link: TakeoffLink | undefined, offers: readonly TakeoffQuantityOffer[]): TakeoffLineState | null {
  if (!link) return null;
  const offer = offers.find(candidate => candidate.itemId === link.itemId);
  const held = offer ? undefined : heldItems(offers).get(link.itemId);
  if (held) return { state: "missing", label: link.label, held: held.held };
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
/** What a priced line says when its takeoff item gives no quantity: held for overlap review, gone into an item, or gone. */
export function missingTakeoffSentence(link: TakeoffLink, state: Extract<TakeoffLineState, { state: "missing" }>): string {
  if (state.held) return `The takeoff withholds ${state.label}: ${heldWords(state.held)}. Review ${state.held === 1 ? "it" : "them"} in Takeoff; until then this item cannot be priced from the takeoff.`;
  return isMeasurementLink(link.itemId) ? `The takeoff no longer lists ${state.label} on its own (it may now be inside an item).` : `The takeoff has no counted quantity for ${state.label} any more.`;
}
/** The plain refusal sentence for a quote made while linked lines are out of date or withheld by the takeoff, or null. */
export function staleQuoteProblem(library: PriceBookLibrary, offers: readonly TakeoffQuantityOffer[] | null | undefined): string | null {
  if (!offers) return null;
  const all = staleTakeoffLines(library, offers);
  if (!all.length) return null;
  const withheld = [...new Map(all.flatMap(entry => entry.state.state === "missing" && entry.state.held ? [[entry.state.label, entry.state.held] as const] : [])).entries()];
  const heldSentence = withheld.length === 0 ? null
    : `The takeoff withholds ${withheld.map(([label, held]) => `${label}: ${heldWords(held)}`).join("; ")}, and a quote cannot carry a quantity the takeoff withholds. Review ${withheld.length === 1 && withheld[0][1] === 1 ? "it" : "them"} in Takeoff, then update the priced ${withheld.length === 1 ? "line" : "lines"} and prepare the quote.`;
  const stale = all.filter(entry => !(entry.state.state === "missing" && entry.state.held));
  if (!stale.length) return heldSentence;
  const names = [...new Set(stale.map(entry => entry.state.label))].join(", ");
  const fromModel = stale.map(entry => isModelLink(library.worksheet.find(line => line.id === entry.lineId)?.takeoff?.itemId ?? ""));
  const what = fromModel.every(Boolean) ? "3D model" : fromModel.some(Boolean) ? "takeoff or the 3D model" : "takeoff";
  return `${heldSentence ? heldSentence + " " : ""}The ${what} changed after ${stale.length === 1 ? "this line was" : "these lines were"} priced (${names}). Open Estimate > Priced worksheet and update ${stale.length === 1 ? "it" : "them"} to ${what === "takeoff" ? "the takeoff quantity" : what === "3D model" ? "the 3D model quantity" : "the current quantity"}, then prepare the quote.`;
}

/** Brings one linked line up to the takeoff quantity: a single library revision, the line keeps its rate. */
export function updateLineFromTakeoff(library: PriceBookLibrary, lineId: string, offers: readonly TakeoffQuantityOffer[]): PriceBookLibrary {
  const line = library.worksheet.find(candidate => candidate.id === lineId);
  if (!line?.takeoff) throw Error("This line is not linked to a takeoff item.");
  const offer = offers.find(candidate => candidate.itemId === line.takeoff!.itemId);
  if (!offer && isModelLink(line.takeoff.itemId)) throw Error("The 3D model is not open for this drawing, so there is no wall length to update to. Open Visualise and try again, or keep the quantity.");
  const held = offer ? undefined : heldItems(offers).get(line.takeoff.itemId);
  if (held) throw Error(`${held.label} has ${held.held} measurement${held.held === 1 ? "" : "s"} held for overlap review in the takeoff, so there is no quantity to update to until ${held.held === 1 ? "it is" : "they are"} reviewed. Review ${held.held === 1 ? "it" : "them"} in Takeoff.`);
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
