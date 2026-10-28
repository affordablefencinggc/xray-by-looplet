import { priceBookLibrarySchema, type PriceBookLibrary } from "./priceBooks.ts";

/** E-06: preview, apply and undo moving priced worksheet lines to another revision of the same price book. */
export type ApplyEntry = {
  lineId: string; stockCode: string; status: "change" | "unchanged" | "skipped" | "kept-manual"; reason?: string;
  fromRevision: number; fromSourceLine: number; fromRate: number; toSourceLine?: number; toRate?: number; delta?: string;
};
export type ApplyPlan = {
  bookId: string; revision: number; libraryRevision: number; entries: ApplyEntry[];
  counts: { change: number; unchanged: number; skipped: number; keptManual: number };
};
export type ApplyUndo = NonNullable<PriceBookLibrary["lastApply"]>;

const micros = (rate: number) => Math.round(rate * 1e6);
function deltaText(from: number, to: number) {
  const diff = micros(to) - micros(from), sign = diff < 0 ? "-" : "", abs = Math.abs(diff);
  const fraction = String(abs % 1e6).padStart(6, "0").replace(/0+$/, "");
  return `${sign}${Math.floor(abs / 1e6)}${fraction ? `.${fraction}` : ""}`;
}

export function planPriceBookApply(library: PriceBookLibrary, input: { bookId: string; revision: number; manualLineIds?: string[] }): ApplyPlan {
  const current = priceBookLibrarySchema.parse(library);
  const book = current.books.find(b => b.id === input.bookId);
  if (!book) throw Error("Price book no longer exists. Reload the library.");
  if (book.archived) throw Error("Restore the archived price book before applying it.");
  const target = book.revisions.find(r => r.revision === input.revision);
  if (!target) throw Error(`Price book revision ${input.revision} does not exist.`);
  const manual = new Set(input.manualLineIds ?? []);
  const entries: ApplyEntry[] = [];
  for (const line of current.worksheet) {
    if (line.bookId !== book.id) continue;
    const from = book.revisions.find(r => r.revision === line.bookRevision)!;
    const fromRow = from.rows.find(r => r.sourceLine === line.sourceLine)!;
    const base = { lineId: line.id, stockCode: fromRow.stockCode, fromRevision: line.bookRevision, fromSourceLine: line.sourceLine, fromRate: fromRow.rate };
    if (manual.has(line.id)) { entries.push({ ...base, status: "kept-manual", reason: "Manual override kept; its rate is not replaced." }); continue; }
    if (line.bom) { entries.push({ ...base, status: "skipped", reason: "Priced from the material register mapping; change that mapping to use the new revision." }); continue; }
    if (line.bookRevision === target.revision) { entries.push({ ...base, status: "unchanged" }); continue; }
    const skip = (reason: string) => entries.push({ ...base, status: "skipped", reason });
    if (!fromRow.stockCode) { skip("No stock code to match against the new revision."); continue; }
    if (from.metadata.currency !== target.metadata.currency) { skip(`Currency differs (${from.metadata.currency} to ${target.metadata.currency}); no conversion is applied.`); continue; }
    if (from.metadata.taxBasis !== target.metadata.taxBasis || from.metadata.taxPercent !== target.metadata.taxPercent) { skip("Tax basis differs between revisions."); continue; }
    const match = target.rows.find(r => r.stockCode.toLocaleLowerCase() === fromRow.stockCode.toLocaleLowerCase());
    if (!match) { skip("Stock code is not in the new revision."); continue; }
    if (match.unit.trim().toLocaleLowerCase() !== fromRow.unit.trim().toLocaleLowerCase()) { skip(`Unit differs (${fromRow.unit} to ${match.unit}); no unit conversion is applied.`); continue; }
    entries.push({ ...base, status: "change", toSourceLine: match.sourceLine, toRate: match.rate, delta: deltaText(fromRow.rate, match.rate) });
  }
  const count = (s: ApplyEntry["status"]) => entries.filter(e => e.status === s).length;
  return { bookId: book.id, revision: target.revision, libraryRevision: current.revision, entries,
    counts: { change: count("change"), unchanged: count("unchanged"), skipped: count("skipped"), keptManual: count("kept-manual") } };
}

export function applyPriceBookPlan(library: PriceBookLibrary, plan: ApplyPlan, now = new Date().toISOString()): { library: PriceBookLibrary; undo: ApplyUndo } {
  const current = priceBookLibrarySchema.parse(library);
  if (current.revision !== plan.libraryRevision) throw Error("The library changed since this preview. Preview again before applying.");
  const changes = new Map(plan.entries.filter(e => e.status === "change").map(e => [e.lineId, e]));
  if (!changes.size) throw Error("No lines change, so there is nothing to apply.");
  const worksheet = current.worksheet.map(line => {
    const entry = changes.get(line.id);
    if (!entry) return line;
    if (line.bookRevision !== entry.fromRevision || line.sourceLine !== entry.fromSourceLine) throw Error("The library changed since this preview. Preview again before applying.");
    return { ...line, bookRevision: plan.revision, sourceLine: entry.toSourceLine! };
  });
  const undo: ApplyUndo = { bookId: plan.bookId, appliedRevision: plan.revision, appliedAt: now,
    lines: [...changes.values()].map(e => ({ lineId: e.lineId, previousRevision: e.fromRevision, previousSourceLine: e.fromSourceLine, appliedSourceLine: e.toSourceLine! })) };
  return { library: priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, worksheet, lastApply: undo }), undo };
}

/** Restores the pins recorded by the last apply. Refuses, changing nothing, if any of those lines moved since. */
export function undoPriceBookApply(library: PriceBookLibrary): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library), undo = current.lastApply;
  if (!undo) throw Error("There is no price book apply to undo.");
  const byId = new Map(undo.lines.map(l => [l.lineId, l]));
  const worksheet = current.worksheet.map(line => {
    const entry = byId.get(line.id);
    if (!entry) return line;
    if (line.bookId !== undo.bookId || line.bookRevision !== undo.appliedRevision || line.sourceLine !== entry.appliedSourceLine)
      throw Error("A line changed after the price book was applied, so undo would overwrite newer work. Nothing was restored.");
    return { ...line, bookRevision: entry.previousRevision, sourceLine: entry.previousSourceLine };
  });
  if (undo.lines.some(l => !current.worksheet.some(w => w.id === l.lineId)))
    throw Error("A line changed after the price book was applied (it was removed). Nothing was restored.");
  const { lastApply: _cleared, ...rest } = current;
  return priceBookLibrarySchema.parse({ ...rest, revision: current.revision + 1, worksheet });
}

/**
 * E-06 (second slice): remove a whole price book from the priced lines. The preview lists every line priced from the book; a line the estimator
 * keeps stays, and a line priced from the material register is skipped (its mapping decides, as for an apply). Applying records each removed line
 * exactly, with its position, so the removal can be undone. Nothing else in the library changes; the price book itself stays in the library.
 */
export type RemovalEntry = { lineId: string; stockCode: string; status: "remove" | "kept-manual" | "skipped"; reason?: string; rate: number; quantity: string };
export type RemovalPlan = { bookId: string; libraryRevision: number; entries: RemovalEntry[]; counts: { remove: number; keptManual: number; skipped: number } };

export function planPriceBookRemoval(library: PriceBookLibrary, input: { bookId: string; keptLineIds?: string[] }): RemovalPlan {
  const current = priceBookLibrarySchema.parse(library);
  const book = current.books.find(b => b.id === input.bookId);
  if (!book) throw Error("Price book no longer exists. Reload the library.");
  const kept = new Set(input.keptLineIds ?? []);
  const entries: RemovalEntry[] = current.worksheet.filter(line => line.bookId === book.id).map(line => {
    const row = book.revisions.find(r => r.revision === line.bookRevision)!.rows.find(r => r.sourceLine === line.sourceLine)!;
    const base = { lineId: line.id, stockCode: row.stockCode, rate: row.rate, quantity: line.quantity };
    if (line.bom) return { ...base, status: "skipped" as const, reason: "Priced from the material register mapping; change that mapping instead." };
    if (kept.has(line.id)) return { ...base, status: "kept-manual" as const, reason: "Kept at its current rate." };
    return { ...base, status: "remove" as const };
  });
  const count = (s: RemovalEntry["status"]) => entries.filter(e => e.status === s).length;
  return { bookId: book.id, libraryRevision: current.revision, entries, counts: { remove: count("remove"), keptManual: count("kept-manual"), skipped: count("skipped") } };
}

export function applyPriceBookRemoval(library: PriceBookLibrary, plan: RemovalPlan, now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  if (current.revision !== plan.libraryRevision) throw Error("The library changed since this preview. Preview again before removing.");
  const going = new Set(plan.entries.filter(e => e.status === "remove").map(e => e.lineId));
  if (!going.size) throw Error("No line would be removed, so there is nothing to remove.");
  const removed = current.worksheet.flatMap((line, index) => (going.has(line.id) ? [{ index, line }] : []));
  if (removed.length !== going.size) throw Error("The library changed since this preview. Preview again before removing.");
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, worksheet: current.worksheet.filter(line => !going.has(line.id)),
    lastRemoval: { bookId: plan.bookId, removedAt: now, lines: removed } });
}

/** Puts the removed lines back where they stood. Refuses, changing nothing, if a removed line is already back in the worksheet. */
export function undoPriceBookRemoval(library: PriceBookLibrary): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library), undo = current.lastRemoval;
  if (!undo) throw Error("There is no price book removal to undo.");
  if (undo.lines.some(r => current.worksheet.some(w => w.id === r.line.id))) throw Error("A removed line is already back in the priced lines, so undo would duplicate it. Nothing was restored.");
  const worksheet = [...current.worksheet];
  for (const { index, line } of [...undo.lines].sort((a, b) => a.index - b.index)) worksheet.splice(Math.min(index, worksheet.length), 0, line);
  const { lastRemoval: _cleared, ...rest } = current;
  return priceBookLibrarySchema.parse({ ...rest, revision: current.revision + 1, worksheet });
}
