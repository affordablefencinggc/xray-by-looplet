import type { FencingJob } from "./domain.ts";
import type { PriceBookLibrary } from "./pricing/priceBooks.ts";
import { missingTakeoffSentence, takeoffLineState, takeoffQuantityOffers, type TakeoffQuantityOffer } from "./pricing/takeoffQuantities.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "./takeoffItems.ts";

/**
 * Q-07: is the priced worksheet behind the takeoff it was priced from? A worksheet line made from a takeoff item remembers that item and the quantity it was priced at, and the
 * worksheet screen already says when the takeoff has moved, and a quote is refused until the line is brought up to date. The Exports list judged a worksheet CSV or XLSX only by
 * the price-book revision, and the "Drawing, model and quantity check" did not look at the worksheet, so after a run was shortened both said everything was fine. This module is the
 * rule for what they now say. It reads nothing and writes nothing: the panels pass in the saved price books and the takeoff's offers, and show the words. It never changes an export's
 * own Current or Out of date state, which stays the price-book revision's to say.
 */
export type DriftLine = { lineId: string; label: string; unit: string; was: string; now: string | null; why: "changed" | "missing"; sentence: string };
export type WorksheetDrift =
  /** No worksheet line is priced from the takeoff: there is nothing to compare. */
  | { state: "no-links" }
  /** Every linked line was checked and matches its takeoff item. */
  | { state: "current"; linked: number }
  /** At least one linked line is out of date with the takeoff. `unchecked` lines (priced from the 3D model while it is not open) could not be checked. */
  | { state: "behind"; linked: number; behind: DriftLine[]; unchecked: number }
  /** Nothing is known to be behind, but not every linked line could be checked, so nothing is said to be current. `checked` lines were checked and match. */
  | { state: "cannot-check"; linked: number; reason: "takeoff-unavailable" | "model-closed"; checked: number };
export type Show = (quantity: string, unit: string) => string;
const metric: Show = (quantity, unit) => `${quantity} ${unit}`;

/** The export kinds judged by the price-book revision: the priced worksheet's CSV and XLSX. */
export const WORKSHEET_EXPORT_KINDS: ReadonlySet<string> = new Set(["priced-worksheet-csv", "priced-worksheet-xlsx"]);

/**
 * `offers` is what the takeoff offers now, with the 3D model's wall offers added when the model is open (the way the worksheet screen builds it), or null when the takeoff cannot be
 * read because the drawing is not open and verified. A line priced from the 3D model while the model is closed has no offer to compare with: it is counted as unchecked, never as current.
 */
export function worksheetTakeoffDrift(library: PriceBookLibrary | null, offers: readonly TakeoffQuantityOffer[] | null): WorksheetDrift {
  const linked = (library?.worksheet ?? []).filter(line => line.takeoff);
  if (!library || linked.length === 0) return { state: "no-links" };
  if (offers === null) return { state: "cannot-check", linked: linked.length, reason: "takeoff-unavailable", checked: 0 };
  const behind: DriftLine[] = [];
  let unchecked = 0, current = 0;
  for (const line of linked) {
    const link = line.takeoff!;
    const state = takeoffLineState(link, offers);
    if (!state) continue;
    if (state.state === "unchecked") unchecked++;
    else if (state.state === "current") current++;
    else if (state.state === "changed") behind.push({ lineId: line.id, label: state.label, unit: state.unit, was: state.was, now: state.now, why: "changed", sentence: "" });
    else behind.push({ lineId: line.id, label: state.label, unit: link.unit, was: link.quantity, now: null, why: "missing", sentence: missingTakeoffSentence(link, state) });
  }
  if (behind.length) return { state: "behind", linked: linked.length, behind: behind.map(entry => ({ ...entry, sentence: entry.sentence || `${entry.label} is priced at ${entry.was} ${entry.unit}; the takeoff now says ${entry.now} ${entry.unit}.` })), unchecked };
  if (unchecked) return { state: "cannot-check", linked: linked.length, reason: "model-closed", checked: current };
  return { state: "current", linked: linked.length };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const MAX_NAMED = 3;
/** The sentence for one line, in the unit the person reads (`show`), for the two panels. */
function lineSentence(entry: DriftLine, show: Show): string {
  return entry.why === "changed" ? `${entry.label} is priced at ${show(entry.was, entry.unit)}; the takeoff now says ${show(entry.now ?? "", entry.unit)}.` : entry.sentence;
}
const modelWords = (n: number) => `${n} ${plural(n, "line", "lines")} priced from the 3D model while the model is not open`;

/** What a worksheet export says about the takeoff, or null when there is nothing to add. Only a Current worksheet export gets a note: it holds the worksheet as it stands now. */
export function worksheetDriftNote(drift: WorksheetDrift, entry: { kind: string }, status: "current" | "out-of-date" | "unknown", show: Show = metric): string | null {
  if (!WORKSHEET_EXPORT_KINDS.has(entry.kind) || status !== "current") return null;
  if (drift.state === "behind") {
    const named = drift.behind.slice(0, MAX_NAMED).map(line => lineSentence(line, show)).join(" ");
    const left = drift.behind.length - MAX_NAMED;
    const more = left > 0 ? ` ${left} more ${plural(left, "line", "lines")} not named here.` : "";
    const n = drift.behind.length;
    const unchecked = drift.unchecked ? ` Cannot check ${modelWords(drift.unchecked)}: open Visualise to check ${plural(drift.unchecked, "it", "them")}.` : "";
    return `The takeoff has changed since this worksheet was priced: ${n} of ${drift.linked} linked ${plural(drift.linked, "line", "lines")} ${plural(n, "is", "are")} out of date. ${named}${more} Open Estimate > Priced worksheet to update ${plural(n, "it", "them")}. This file holds the old ${plural(n, "quantity", "quantities")}.${unchecked}`;
  }
  if (drift.state === "cannot-check") {
    if (drift.reason === "takeoff-unavailable") return "Cannot check this worksheet against the takeoff: the takeoff cannot be read now because the drawing is not open and verified. Open the drawing and look at this list again.";
    const n = drift.linked - drift.checked;
    return `Cannot check ${modelWords(n)}: open Visualise to check ${plural(n, "it", "them")}.${drift.checked ? ` The other ${drift.checked} linked ${plural(drift.checked, "line", "lines")} ${plural(drift.checked, "was", "were")} checked and ${plural(drift.checked, "matches", "match")} the takeoff.` : ""}`;
  }
  return null;
}

export type WorksheetSection = { status: "none" | "unknown" | "agree" | "differ"; summary: string; findings: { code: "worksheet-behind-takeoff" | "worksheet-cannot-check"; state: "differ" | "note"; message: string }[] };
/** The consistency panel's section for the priced worksheet against the takeoff. */
export function worksheetConsistencySection(drift: WorksheetDrift, show: Show = metric): WorksheetSection {
  if (drift.state === "no-links") return { status: "none", summary: "No worksheet line is priced from the takeoff, so there is nothing to compare.", findings: [] };
  if (drift.state === "current") return { status: "agree", summary: `Each of the ${drift.linked} worksheet ${plural(drift.linked, "line", "lines")} priced from the takeoff still matches it.`, findings: [] };
  if (drift.state === "behind") {
    const n = drift.behind.length;
    return {
      status: "differ",
      summary: `${n} of ${drift.linked} priced ${plural(drift.linked, "line is", "lines are")} out of date with the takeoff.${drift.unchecked ? ` Cannot check ${modelWords(drift.unchecked)}.` : ""} A quote is refused until they are updated; the worksheet CSV and XLSX exports hold the old ${plural(n, "quantity", "quantities")}.`,
      findings: [
        ...drift.behind.map(line => ({ code: "worksheet-behind-takeoff" as const, state: "differ" as const, message: lineSentence(line, show) })),
        ...(drift.unchecked ? [{ code: "worksheet-cannot-check" as const, state: "note" as const, message: `Cannot check ${modelWords(drift.unchecked)}: open Visualise to check ${plural(drift.unchecked, "it", "them")}.` }] : []),
      ],
    };
  }
  const message = worksheetDriftNote(drift, { kind: "priced-worksheet-csv" }, "current", show) ?? "";
  return { status: "unknown", summary: drift.reason === "takeoff-unavailable" ? "Cannot check the worksheet against the takeoff: the drawing is not open and verified." : `Cannot check every line of the worksheet against the takeoff: ${modelWords(drift.linked - drift.checked)}.`, findings: [{ code: "worksheet-cannot-check", state: "note", message }] };
}

/** The consistency panel's headline: the old sentences when nothing is wrong, the worksheet's lines counted as disagreements, and a plain word when a part could not be checked. */
export function consistencyHeadline(differing: number, drift: WorksheetDrift): string {
  const total = differing + (drift.state === "behind" ? drift.behind.length : 0);
  const base = total ? `${total} disagreement${total === 1 ? "" : "s"} found between the saved records` : "Nothing found out of step between the saved records";
  if (drift.state === "cannot-check") return `${base}${total ? ", and" : ", but"} the priced worksheet could not be checked against the takeoff.`;
  return `${base}.`;
}

export type PlanReadiness = { persistenceHydrated: boolean; activePlanProjectId: string | null; activePlanBinary: { documentId: string; sha256: string } | null; documentState: string };
/**
 * What the takeoff offers, or null while the drawing is not open and verified (the takeoff is unknown then). The same rule Studio.tsx uses for the priced worksheet's own offers: the
 * saved drawing must be the active one, its file loaded and matching its recorded hash, or be a sample.
 */
export function takeoffOffersWhenReady(job: FencingJob, ready: PlanReadiness): TakeoffQuantityOffer[] | null {
  const document = job.documents.find(entry => entry.id === job.activeDocumentId);
  const verified = ready.persistenceHydrated && Boolean(document && (document.source === "sample" || (document.sha256 && ready.activePlanProjectId === job.id
    && ready.activePlanBinary?.documentId === document.id && ready.activePlanBinary.sha256 === document.sha256 && ready.documentState === "ready")));
  return verified ? takeoffQuantityOffers(computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true }))) : null;
}
