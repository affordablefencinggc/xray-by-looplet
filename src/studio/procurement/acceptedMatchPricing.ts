import { addPricedLine, priceBookLibrarySchema, priceLineAmount, type PriceBookLibrary } from "../pricing/priceBooks.ts";
import { acceptedMatchPriceInUse } from "./acceptedMatchPriceLink.ts";

/** Older worksheet readers reject unrecognized fields. The action can be offered when storage supports its link. */
export function acceptedMatchPricingAvailable(): boolean {
  return Object.hasOwn(priceBookLibrarySchema.shape.worksheet.element.shape, "acceptedMatch");
}

export function previewAcceptedMatchPrice(library: PriceBookLibrary, matchId: string) {
  const current = priceBookLibrarySchema.parse(library);
  const match = current.procurement?.matches.find(candidate => candidate.id === matchId);
  if (!match) throw Error("Choose an existing accepted product match.");
  if (match.substitution) throw Error("This product is an approved alternative. Choose a product that meets the requested requirements.");
  const item = current.procurement!.items.find(candidate => candidate.id === match.itemId)!;
  if (acceptedMatchPriceInUse(current, item.id))
    throw Error("This requested item already has a priced or restorable line for its full quantity.");
  const book = current.books.find(candidate => candidate.id === match.bookId)!;
  if (book.archived) throw Error("Restore the archived supplier book before pricing this match.");
  const revision = book.revisions.find(candidate => candidate.revision === match.bookRevision)!;
  const row = revision.rows.find(candidate => candidate.sourceLine === match.sourceLine)!;
  if (row.rate === null) throw Error("This supplier product is quoted-only (price on supplier quote) and cannot be priced as a numeric line.");
  const amount = priceLineAmount(row.rate, item.quantity, revision.metadata.amountDecimals);
  return { match, item, book, revision, row, amount };
}

/** Price exactly the selected accepted match, at its reviewed rate and full requested quantity. */
export function priceAcceptedMatch(library: PriceBookLibrary, matchId: string, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const { match, item } = previewAcceptedMatchPrice(library, matchId);
  if (!acceptedMatchPricingAvailable()) throw Error("This worksheet version cannot save an accepted product match.");
  const next = addPricedLine(library, match.bookId, match.bookRevision, match.sourceLine, item.quantity, makeId, now);
  const line = { ...next.worksheet.at(-1)!, acceptedMatch: { matchId: match.id, itemId: item.id } };
  return priceBookLibrarySchema.parse({ ...next, worksheet: [...next.worksheet.slice(0, -1), line] });
}
