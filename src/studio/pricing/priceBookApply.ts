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
    if (fromRow.rate === null) continue;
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
    if (match.rate === null) { skip("The new revision marks this item quoted-only (price on supplier quote); review instead of replacing with zero."); continue; }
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
export type RemovalPlan = { bookId: string; libraryRevision: number; entries: RemovalEntry[]; counts: { remove: number; keptManual: number; skipped: number };
  /** Why the book cannot be archived with this removal, or null when it can (nothing in the worksheet or the material register would still use it). */
  archiveBlocked: string | null };
export type PriceBookRemovalRecord = NonNullable<PriceBookLibrary["removals"]>[number];

/** E-06 (third slice): this many removals are kept, and can be undone one at a time, newest first. An older one drops out and its lines stay removed. */
export const PRICE_BOOK_REMOVAL_HISTORY = 10;

/** Every removal that can still be undone, oldest first. A record saved before the history existed (`lastRemoval`) counts as the oldest. */
export function removalHistory(library: PriceBookLibrary): PriceBookRemovalRecord[] {
  return [...(library.lastRemoval ? [library.lastRemoval] : []), ...(library.removals ?? [])];
}
const withHistory = (library: PriceBookLibrary, history: PriceBookRemovalRecord[]) => {
  const { lastRemoval: _legacy, removals: _old, ...rest } = library;
  return history.length ? { ...rest, removals: history.slice(-PRICE_BOOK_REMOVAL_HISTORY) } : rest;
};

export function planPriceBookRemoval(library: PriceBookLibrary, input: { bookId: string; keptLineIds?: string[] }): RemovalPlan {
  const current = priceBookLibrarySchema.parse(library);
  const book = current.books.find(b => b.id === input.bookId);
  if (!book) throw Error("Price book no longer exists. Reload the library.");
  const kept = new Set(input.keptLineIds ?? []);
  const entries: RemovalEntry[] = current.worksheet.filter(line => line.bookId === book.id).map(line => {
    const row = book.revisions.find(r => r.revision === line.bookRevision)!.rows.find(r => r.sourceLine === line.sourceLine)!;
    if (row.rate === null) throw Error("A priced worksheet line references a quoted-only rate.");
    const base = { lineId: line.id, stockCode: row.stockCode, rate: row.rate, quantity: line.quantity };
    if (line.bom) return { ...base, status: "skipped" as const, reason: "Priced from the material register mapping; change that mapping instead." };
    if (kept.has(line.id)) return { ...base, status: "kept-manual" as const, reason: "Kept at its current rate." };
    return { ...base, status: "remove" as const };
  });
  const count = (s: RemovalEntry["status"]) => entries.filter(e => e.status === s).length;
  const counts = { remove: count("remove"), keptManual: count("kept-manual"), skipped: count("skipped") };
  // Archiving hides the book from every rate picker, so it is offered only when nothing would still be priced from it.
  const staying = counts.keptManual + counts.skipped, plural = (n: number) => `${n} line${n === 1 ? "" : "s"}`;
  const archiveBlocked = book.archived ? `${book.name} is already archived.`
    : counts.keptManual ? `${plural(counts.keptManual)} you keep still ${counts.keptManual === 1 ? "uses" : "use"} ${book.name}, so it stays active.`
    : staying ? `${plural(staying)} priced from the material register still ${staying === 1 ? "uses" : "use"} ${book.name}, so it stays active.`
    : (current.bomMappings ?? []).some(m => m.bookId === book.id) ? `A material register mapping still uses ${book.name}, so it stays active.`
    : null;
  return { bookId: book.id, libraryRevision: current.revision, entries, counts, archiveBlocked };
}

export function applyPriceBookRemoval(library: PriceBookLibrary, plan: RemovalPlan, now = new Date().toISOString(), options: { archive?: boolean } = {}): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  if (current.revision !== plan.libraryRevision) throw Error("The library changed since this preview. Preview again before removing.");
  if (options.archive && plan.archiveBlocked) throw Error(`The book cannot be archived: ${plan.archiveBlocked} Nothing was removed.`);
  const going = new Set(plan.entries.filter(e => e.status === "remove").map(e => e.lineId));
  if (!going.size) throw Error("No line would be removed, so there is nothing to remove.");
  const removed = current.worksheet.flatMap((line, index) => (going.has(line.id) ? [{ index, line }] : []));
  if (removed.length !== going.size) throw Error("The library changed since this preview. Preview again before removing.");
  const record: PriceBookRemovalRecord = { bookId: plan.bookId, removedAt: now, lines: removed, ...(options.archive ? { archivedBook: true as const } : {}) };
  return priceBookLibrarySchema.parse({ ...withHistory(current, [...removalHistory(current), record]), revision: current.revision + 1,
    worksheet: current.worksheet.filter(line => !going.has(line.id)),
    books: options.archive ? current.books.map(b => b.id === plan.bookId ? { ...b, archived: true } : b) : current.books });
}

/** Undoes the newest removal: its lines go back where they stood, and a book it archived is active again. Undone one at a time,
 * newest first, each restores the worksheet as it was before that removal. Refuses, changing nothing, if a removed line is already back. */
export function undoPriceBookRemoval(library: PriceBookLibrary): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library), history = removalHistory(current), undo = history.at(-1);
  if (!undo) throw Error("There is no price book removal to undo.");
  if (undo.lines.some(r => current.worksheet.some(w => w.id === r.line.id))) throw Error("A removed line is already back in the priced lines, so undo would duplicate it. Nothing was restored.");
  const worksheet = [...current.worksheet];
  for (const { index, line } of [...undo.lines].sort((a, b) => a.index - b.index)) worksheet.splice(Math.min(index, worksheet.length), 0, line);
  return priceBookLibrarySchema.parse({ ...withHistory(current, history.slice(0, -1)), revision: current.revision + 1, worksheet,
    books: undo.archivedBook ? current.books.map(b => b.id === undo.bookId ? { ...b, archived: false } : b) : current.books });
}
