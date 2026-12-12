import { composeEstimate, type ComposedGroup } from "./estimateComposition.ts";
import { buildQuoteDraft, type QuoteRegister } from "./quotePdf.ts";
import type { PriceBookLibrary } from "./priceBooks.ts";
import type { IssuedQuote, QuoteDraft, QuoteLineSource } from "./quoteRecord.ts";
import { captureQuoteSources, quoteSourceProblem, verifyIssuedQuote } from "./quoteSeal.ts";
import type { TakeoffQuantityOffer } from "./takeoffQuantities.ts";

type Book = QuoteDraft["pricingBasis"]["books"][number];
export type RevisionLine = { line: QuoteDraft["lines"][number]; source: QuoteLineSource; book: Book };
export type LineChange = { key: string; before?: RevisionLine; after?: RevisionLine; reasons: string[]; difference: string | null };
export type GroupChange = {
  key: string; currency: string; taxBasis: string; taxPercent: number | null;
  before: string; after: string; difference: string;
  components: { name: string; difference: string }[];
};
export type QuoteComparison = { blocked: string } | {
  groups: GroupChange[]; changes: LineChange[] | null; unchanged: number; warnings: string[];
};

// Subtract the actual rounded amounts, never a rate difference times a new quantity.
function signed(value: bigint, precision: number) {
  const digits = (value < 0n ? -value : value).toString().padStart(precision + 1, "0");
  return (value < 0n ? "-" : value > 0n ? "+" : "") +
    (precision ? digits.slice(0, -precision) + "." + digits.slice(-precision) : digits);
}

function difference(before: string, after: string) {
  const places = Math.max(before.split(".")[1]?.length ?? 0, after.split(".")[1]?.length ?? 0);
  const minor = (value: string) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(places, "0"));
  };
  return signed(minor(after) - minor(before), places);
}

function indexLines(quote: QuoteDraft, sources: QuoteLineSource[], projectId: string) {
  const books = new Map(quote.pricingBasis.books.map(book => [book.id + ":" + book.revision, book]));
  const lines = new Map<string, RevisionLine>();
  const ids = new Set<string>();
  if (sources.length !== quote.lines.length || books.size !== quote.pricingBasis.books.length) throw Error("Incomplete source records");
  for (const [i, source] of sources.entries()) {
    // A removed and re-added mapping can have a new worksheet ID. Material keys
    // are unique within this project. Never match by description, position or SKU.
    const key = source.materialKey ? "material:" + source.materialKey : "line:" + source.lineId;
    const book = books.get(source.bookId + ":" + source.bookRevision);
    if (source.projectId !== projectId || !book || ids.has(source.lineId) || lines.has(key)) throw Error("Ambiguous source records");
    ids.add(source.lineId);
    lines.set(key, { source, line: quote.lines[i], book });
  }
  return lines;
}

function compareLines(before: Map<string, RevisionLine>, after: Map<string, RevisionLine>) {
  const changes: LineChange[] = [];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(key), b = after.get(key);
    const reasons: string[] = [];
    if (!a || !b) reasons.push(b ? "Added" : "Removed");
    else {
      const old = a.line, next = b.line;
      if (Number(old.quantity) !== Number(next.quantity)) reasons.push("Quantity");
      const from = a.source.drawing, to = b.source.drawing;
      if (from && to) {
        if (from.documentId !== to.documentId || from.sourceSha256 !== to.sourceSha256 ||
            from.drawingNumber !== to.drawingNumber || from.revisionLabel !== to.revisionLabel ||
            from.drawingId !== to.drawingId || from.previous?.documentId !== to.previous?.documentId ||
            from.previous?.sourceSha256 !== to.previous?.sourceSha256) {
          const successor = from.drawingId && from.drawingId === to.drawingId && from.documentId !== to.documentId &&
            to.previous?.documentId === from.documentId && to.previous.sourceSha256 === from.sourceSha256;
          reasons.push(successor ? "Drawing revision" : "Drawing source");
        } else if (from.measurementSha256 !== to.measurementSha256) reasons.push("Measurement evidence");
      }
      if (old.unit !== next.unit) reasons.push("Unit");
      if (old.rate !== next.rate) reasons.push("Rate");
      if (old.currency !== next.currency) reasons.push("Currency");
      if (old.taxBasis !== next.taxBasis || old.taxPercent !== next.taxPercent) reasons.push("Tax");
      if (old.stockCode !== next.stockCode || old.description !== next.description) reasons.push("Item");
      if (old.source !== next.source || a.source.takeoffItemId !== b.source.takeoffItemId || a.source.materialBasis !== b.source.materialBasis ||
          a.source.wastePercent !== b.source.wastePercent || a.source.measuredQuantity !== b.source.measuredQuantity) reasons.push("Quantity source");
      if (a.book.id !== b.book.id || a.book.revision !== b.book.revision || a.book.sha256 !== b.book.sha256 ||
          a.source.sourceLine !== b.source.sourceLine) reasons.push("Rate source");
      if (!reasons.length && old.amount !== next.amount) reasons.push("Amount");
    }
    if (!reasons.length) continue;
    const comparable = !a || !b || (a.line.currency === b.line.currency && a.line.taxBasis === b.line.taxBasis && a.line.taxPercent === b.line.taxPercent && a.line.unit === b.line.unit);
    changes.push({ key, before: a, after: b, reasons, difference: comparable ? difference(a?.line.amount ?? "0", b?.line.amount ?? "0") : null });
  }
  return changes;
}

function indexGroups(groups: ComposedGroup[]) {
  const result = new Map<string, ComposedGroup>();
  for (const g of groups) {
    const key = JSON.stringify([g.currency, g.taxBasis, g.taxPercent]);
    if (result.has(key) || !Number.isInteger(g.decimals) || g.decimals < 0 || g.decimals > 4 ||
        !Number.isSafeInteger(g.totalMinor) || signed(BigInt(g.totalMinor), g.decimals).replace(/^\+/, "") !== g.total)
      throw Error("Invalid group");
    result.set(key, g);
  }
  return result;
}

function compareGroups(before: ComposedGroup[], after: ComposedGroup[]): GroupChange[] {
  const left = indexGroups(before), right = indexGroups(after);
  return [...new Set([...left.keys(), ...right.keys()])].map(key => {
    const a = left.get(key), b = right.get(key), group = (a ?? b)!;
    const precision = Math.max(a?.decimals ?? 0, b?.decimals ?? 0);
    const breakdown = (g?: ComposedGroup) => {
      if (!g) return [0n, 0n, 0n, 0n, 0n, 0n, 0n];
      const scale = 10n ** BigInt(precision - g.decimals);
      const money = (v: number) => {
        if (!Number.isSafeInteger(v)) throw Error("Imprecise amount");
        return BigInt(v) * scale;
      };
      const prelim = money(g.preliminariesMinor ?? 0);
      return [money(g.baseMinor) - prelim, prelim, money(g.convertedMinor) - money(g.baseMinor),
        -money(g.discountMinor), money(g.contingencyMinor), money(g.marginMinor), money(g.taxMinor)];
    };
    const old = breakdown(a), next = breakdown(b);
    const deltas = next.map((v, i) => v - old[i]);
    const total = difference(a?.total ?? "0", b?.total ?? "0");
    if (signed(deltas.reduce((sum, n) => sum + n, 0n), precision) !== total) throw Error("Does not reconcile");
    const exchanged = a?.conversions.length || b?.conversions.length;
    const names = [exchanged ? "Priced lines after conversion" : "Priced lines", "Site allowances", exchanged ? "Escalation after conversion" : "Escalation", "Discount", "Contingency", "Margin", "Tax added"];
    return { key, currency: group.currency, taxBasis: group.taxBasis, taxPercent: group.taxPercent,
      before: a?.total ?? "0", after: b?.total ?? "0", difference: total,
      components: deltas.flatMap((delta, i) => delta ? [{ name: names[i], difference: signed(delta, precision) }] : []) };
  });
}

/** Read-only. The frozen currency policy stays in force. A comparison never posts a variation. */
export function compareQuoteRevision(library: PriceBookLibrary, issued: IssuedQuote, register: QuoteRegister | null,
  offers: readonly TakeoffQuantityOffer[] | null): QuoteComparison {
  try {
    const seal = issued.seal;
    if (!seal || seal.delivery.kind !== "quote" || seal.delivery.projectId !== library.jobId ||
        !library.issuedQuotes?.some(q => q.issue.id === issued.issue.id && q.seal?.delivery.contentSha256 === seal.delivery.contentSha256) ||
        !verifyIssuedQuote(issued).ok)
      return { blocked: "Select an intact, approved quote from this project." };
    if (!library.worksheet.length) return { blocked: "Add priced lines to the worksheet before comparing." };
    const problem = quoteSourceProblem(library, register, offers);
    if (problem) return { blocked: problem };
    const { from, customer, reference, validDays, siteAddress, notes } = issued;
    const draft = buildQuoteDraft(library, { from, customer, reference, validDays, siteAddress, notes }, register, new Date(), offers);
    if (draft.taxReviewIssues?.length) return { blocked: "Confirm the tax basis of every line before comparing." };
    if (draft.materialCoverage?.lines.some(line => line.status === "unreviewed"))
      return { blocked: "Review unpriced materials before comparing. Assign a rate or record a reason." };
    const next = composeEstimate(library, seal.composed.targetCurrency);
    const before = seal.lineSources ? indexLines(issued, seal.lineSources, library.jobId) : null;
    const after = indexLines(draft, captureQuoteSources(library, draft, offers), library.jobId);
    if (before) for (const [key, previous] of before) {
      const current = after.get(key);
      if (previous.source.drawing && current?.source.takeoffItemId === previous.source.takeoffItemId && !current?.source.drawing)
        return { blocked: "Reopen the drawing to verify the source of this measured quantity." };
    }
    const changes = before ? compareLines(before, after) : null;
    const warnings: string[] = [];
    const latest = new Map(library.books.map(book => [book.id, book.revisions.at(-1)!.revision]));
    const earlier = library.worksheet.filter(line => line.bookRevision < (latest.get(line.bookId) ?? 0)).length;
    if (earlier) warnings.push(`${earlier} worksheet ${earlier === 1 ? "line uses" : "lines use"} an earlier price book revision. Review these rates before issuing.`);
    if (before && [...before.values()].some(({ source }) => source.takeoffItemId && !source.drawing && !source.takeoffItemId.startsWith("model:")))
      warnings.push("An issued takeoff line has no saved drawing evidence. Its drawing revision cannot be compared.");
    if (!changes) warnings.push("This earlier quote has no saved line identities. Only the totals can be compared.");
    if (next.unconverted.length || seal.composed.unconverted.length) warnings.push("Some currencies lack a reviewed conversion. Review each group separately.");
    // Older approvals could omit the project rate from a measured group while taxing its lines.
    // A new tax key would make one quantity change look like a full credit and a new charge.
    // Preserve the seal and line evidence, but do not offer a misleading total comparison.
    const missingSealedRate = seal.composed.groups.some(g =>
      g.taxBasis === "exclusive" && g.taxPercent === null && g.components.some(c => !c.preliminary));
    if (missingSealedRate)
      warnings.push("The earlier approval omitted a tax rate from its sealed total. Totals are withheld. Review the original issue and obtain a new approval before comparing totals.");
    else if ([...seal.composed.groups, ...next.groups].some(g => g.taxBasis === "exclusive" && g.taxPercent === null))
      warnings.push("A group has no declared tax rate. Its sealed calculation excludes additional tax.");
    if (library.costControl?.some(event => event.quoteId === issued.issue.id)) warnings.push("Check existing variations separately before proposing a change. These totals use the original issue.");
    if ([issued, draft].some(q => q.materialCoverage?.lines.some(line => line.status !== "priced")))
      warnings.push("Materials without a rate are excluded from the priced totals. Review material coverage.");
    return { groups: missingSealedRate ? [] : compareGroups(seal.composed.groups, next.groups), changes,
      unchanged: changes ? after.size - changes.filter(c => c.after).length : 0, warnings };
  } catch {
    return { blocked: "The source records or totals could not be reconciled. Check the issued quote and current prices." };
  }
}
