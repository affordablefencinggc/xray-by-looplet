import { useMemo, useState } from "react";
import { PRICE_BOOK_REMOVAL_HISTORY, applyPriceBookRemoval, planPriceBookRemoval, removalHistory, undoPriceBookRemoval } from "./priceBookApply.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { quoteRate } from "./quoteRecord.ts";

const statusLabel = { remove: "Will be removed", "kept-manual": "Kept (your choice)", skipped: "Kept (material register)" } as const;
const plural = (n: number) => `${n} line${n === 1 ? "" : "s"}`;

/** E-06: preview removing every priced line that comes from one price book, keep chosen lines, remove (and archive the book when nothing
 * still uses it), and undo removals one at a time, newest first. */
export function RemovePriceBookSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const books = library.books.filter(b => library.worksheet.some(w => w.bookId === b.id));
  const [bookId, setBookId] = useState(""), [kept, setKept] = useState<string[]>([]), [previewing, setPreviewing] = useState(false), [error, setError] = useState("");
  const [archive, setArchive] = useState(false);
  const book = books.find(b => b.id === bookId);
  const result = useMemo(() => {
    if (!previewing || !book) return null;
    try { return { plan: planPriceBookRemoval(library, { bookId: book.id, keptLineIds: kept }), error: "" }; }
    catch (e) { return { plan: null, error: priceBookError(e) }; }
  }, [previewing, library, book, kept]);
  const plan = result?.plan ?? null, history = removalHistory(library), nameOf = (id: string) => library.books.find(b => b.id === id)?.name ?? "price book";
  if (!books.length && !history.length) return null;
  const run = (action: () => PriceBookLibrary, message: string) => {
    try { void onSave(action(), message).then(ok => { if (ok) { setPreviewing(false); setKept([]); setArchive(false); setError(""); } }); } catch (e) { setError(priceBookError(e)); }
  };
  const archiving = !!plan && archive && !plan.archiveBlocked;
  return <div className="price-review" aria-label="Remove a price book from the priced lines">
    <h3>Remove a price book from the priced lines</h3>
    <p className="price-help">Take every line priced from one book out of the worksheet. Review each line first and keep any you want; lines priced from the material register follow their mapping and stay. You can also archive the book when nothing still uses it. The {PRICE_BOOK_REMOVAL_HISTORY} most recent removals can be undone, newest first.</p>
    {!!books.length && <div className="price-actions">
      <label>Price book to remove<select aria-label="Price book to remove" value={bookId} onChange={e => { setBookId(e.target.value); setKept([]); setArchive(false); setPreviewing(false); setError(""); }}>
        <option value="">Choose a book</option>{books.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <button className="pill" disabled={!book} onClick={() => { setPreviewing(true); setError(""); }}>Preview removal</button>
    </div>}
    {result?.error && <p role="alert">{result.error}</p>}
    {plan && <>
      <p data-removal-counts><strong>{plan.counts.remove}</strong> will be removed · {plan.counts.keptManual} kept by you · {plan.counts.skipped} kept (material register)</p>
      {plan.entries.map(e => <article key={e.lineId} className="price-book-card" data-removal-status={e.status}>
        <h3>{e.stockCode || "No stock code"} · {statusLabel[e.status]}</h3>
        <p>{e.quantity} at {quoteRate(e.rate)}</p>
        {e.reason && <p className="price-help">{e.reason}</p>}
        {e.status !== "skipped" && <label className="price-keep"><input type="checkbox" aria-label={`Keep ${e.stockCode || e.lineId}`} checked={kept.includes(e.lineId)} onChange={ev => setKept(ev.target.checked ? [...kept, e.lineId] : kept.filter(id => id !== e.lineId))} /> Keep this line</label>}
      </article>)}
      <label className="price-keep"><input type="checkbox" aria-label="Archive the book after removing" checked={archiving} disabled={!!plan.archiveBlocked} onChange={ev => setArchive(ev.target.checked)} /> Archive the book after removing</label>
      <p className="price-help" data-archive-note>{plan.archiveBlocked ?? `Archiving hides ${book?.name} from rate pickers; it stays under Show archived and undo makes it active again.`}</p>
      <div className="price-actions"><button className="pill primary" disabled={disabled || !plan.counts.remove} onClick={() => run(() => applyPriceBookRemoval(library, plan, undefined, { archive: archive && !plan.archiveBlocked }),
        `Removed ${plural(plan.counts.remove)} priced from ${book?.name}${archiving ? " and archived it" : ""}. Undo is available.`)}>Remove {plural(plan.counts.remove)}{archiving ? " and archive" : ""}</button></div>
    </>}
    {!!history.length && <div className="price-review" data-removal-history>
      <h3>Removals you can undo, newest first</h3>
      <ol>{[...history].reverse().map(r => <li key={`${r.bookId}-${r.removedAt}`} data-removal={r.bookId}>{nameOf(r.bookId)}: {plural(r.lines.length)}, removed {r.removedAt.slice(0, 10)}{r.archivedBook ? "; the book was archived" : ""}.</li>)}</ol>
      <div className="price-actions"><button className="pill" disabled={disabled} onClick={() => run(() => undoPriceBookRemoval(library),
        `Removal of ${nameOf(history.at(-1)!.bookId)} undone. Its lines are back where they were${history.at(-1)!.archivedBook ? " and the book is active again" : ""}.`)}>Undo last removal</button></div>
    </div>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
