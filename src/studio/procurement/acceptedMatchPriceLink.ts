import { z } from "zod";
import type { Procurement } from "../pricing/procurement.ts";

/** Both IDs matter when unrelated requests use the same catalogue revision and row. */
export const acceptedMatchPriceLinkSchema = z.object({
  matchId: z.string().uuid(),
  itemId: z.string().uuid(),
}).strict();
type MatchLink = z.infer<typeof acceptedMatchPriceLinkSchema>;

type PriceLine = {
  id: string;
  bookId: string;
  bookRevision: number;
  sourceLine: number;
  quantity: string;
  acceptedMatch?: MatchLink;
  bom?: unknown;
  takeoff?: unknown;
};
type RemovedLines = { lines: { line: PriceLine }[] };
type PriceState = {
  worksheet: PriceLine[];
  procurement?: Pick<Procurement, "items" | "matches">;
  lastRemoval?: RemovedLines;
  removals?: RemovedLines[];
};

export function acceptedMatchPriceLink(line: Pick<PriceLine, "id" | "acceptedMatch">) {
  return line.acceptedMatch;
}

function retainedLines(library: PriceState): PriceLine[] {
  const removals = library.lastRemoval ? [library.lastRemoval, ...(library.removals ?? [])] : library.removals ?? [];
  return library.worksheet.concat(removals.flatMap(record => record.lines.map(entry => entry.line)));
}

export function acceptedMatchPriceInUse(library: PriceState, itemId: string): boolean {
  return retainedLines(library).some(line => line.acceptedMatch?.itemId === itemId);
}

/** The host schema checks the match's grade, size, finish and unit against its saved request and source. */
export function acceptedMatchPriceIssues(library: PriceState): string[] {
  const retained = retainedLines(library);
  const linked = retained.filter(line => line.acceptedMatch);
  if (!linked.length) return [];
  const matches = new Map(library.procurement?.matches.map(match => [match.id, match]));
  const items = new Map(library.procurement?.items.map(item => [item.id, item]));
  const pricedItems = new Set<string>();
  const issues: string[] = [];
  const linkedIds = new Set(linked.map(line => line.id));
  if (retained.filter(line => linkedIds.has(line.id)).length !== linkedIds.size)
    issues.push("A matched price needs a unique line identity across the worksheet and its removal history.");
  for (const line of linked) {
    const { itemId, matchId } = line.acceptedMatch!;
    if (pricedItems.has(itemId)) issues.push("A requested item already has a priced or restorable line for its full quantity.");
    pricedItems.add(itemId);
    if (line.bom || line.takeoff) issues.push("A matched price cannot also take its quantity from the material register or takeoff.");
    const match = matches.get(matchId);
    const item = items.get(itemId);
    if (!match || !item || match.itemId !== itemId) {
      issues.push("A priced or restorable line needs its original accepted product match and requested item.");
      continue;
    }
    if (match.substitution) issues.push("An approved alternative cannot stand in for an accepted product match on a priced line.");
    if (line.bookId !== match.bookId || line.bookRevision !== match.bookRevision || line.sourceLine !== match.sourceLine)
      issues.push("A matched price must keep its accepted supplier book, revision and source line.");
    if (line.quantity !== item.quantity) issues.push("A matched price must keep its requested quantity.");
  }
  return issues;
}

/** Retained worksheet IDs cannot acquire, lose or swap provenance during an ordinary library save. */
export function assertAcceptedMatchPricesPreserved(previous: PriceState, next: PriceState): void {
  const before = retainedLines(previous);
  const after = retainedLines(next);
  if (!before.some(line => line.acceptedMatch) && !after.some(line => line.acceptedMatch)) return;
  const nextLines = new Map(after.map(line => [line.id, line]));
  const oldMatches = new Map(previous.procurement?.matches.map(match => [match.id, match]));
  const newMatches = new Map(next.procurement?.matches.map(match => [match.id, match]));
  const oldItems = new Map(previous.procurement?.items.map(item => [item.id, item]));
  const newItems = new Map(next.procurement?.items.map(item => [item.id, item]));
  for (const line of before) {
    const kept = nextLines.get(line.id);
    if (!kept) continue;
    const oldLink = line.acceptedMatch;
    const newLink = kept.acceptedMatch;
    if (oldLink?.matchId !== newLink?.matchId || oldLink?.itemId !== newLink?.itemId)
      throw Error("An existing priced line cannot change its accepted product match. Remove the line before pricing another match.");
    if (oldLink && (JSON.stringify(oldMatches.get(oldLink.matchId)) !== JSON.stringify(newMatches.get(oldLink.matchId)) ||
        JSON.stringify(oldItems.get(oldLink.itemId)) !== JSON.stringify(newItems.get(oldLink.itemId))))
      throw Error("A priced or restorable line still needs the original checker, supplier match and requested item. Remove its priced line before changing them.");
  }
}
