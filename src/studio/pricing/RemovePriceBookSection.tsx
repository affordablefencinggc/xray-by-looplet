import { useMemo, useState } from "react";
import { applyPriceBookRemoval, planPriceBookRemoval, undoPriceBookRemoval } from "./priceBookApply.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { quoteRate } from "./quoteRecord.ts";

const statusLabel = { remove: "Will be removed", "kept-manual": "Kept (your choice)", skipped: "Kept (material register)" } as const;

/** E-06: preview removing every priced line that comes from one price book, keep chosen lines, remove, and undo the last removal. */
export function RemovePriceBookSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const books = library.books.filter(b => library.worksheet.some(w => w.bookId === b.id));
  const [bookId, setBookId] = useState(""), [kept, setKept] = useState<string[]>([]), [previewing, setPreviewing] = useState(false), [error, setError] = useState("");
  const book = books.find(b => b.id === bookId);
  const result = useMemo(() => {
    if (!previewing || !book) return null;
    try { return { plan: planPriceBookRemoval(library, { bookId: book.id, keptLineIds: kept }), error: "" }; }
    catch (e) { return { plan: null, error: priceBookError(e) }; }
  }, [previewing, library, book, kept]);
  const plan = result?.plan ?? null, last = library.lastRemoval, lastBook = last && library.books.find(b => b.id === last.bookId);
  if (!books.length && !last) return null;
  const run = (action: () => PriceBookLibrary, message: string) => {
    try { void onSave(action(), message).then(ok => { if (ok) { setPreviewing(false); setKept([]); setError(""); } }); } catch (e) { setError(priceBookError(e)); }
  };
  return <div className="price-review" aria-label="Remove a price book from the priced lines">
    <h3>Remove a price book from the priced lines</h3>
    <p className="price-help">Take every line priced from one book out of the worksheet. Review each line first and keep any you want; lines priced from the material register follow their mapping and stay. The book itself stays in the library, and the last removal can be undone.</p>
    {!!books.length && <div className="price-actions">
      <label>Price book to remove<select aria-label="Price book to remove" value={bookId} onChange={e => { setBookId(e.target.value); setKept([]); setPreviewing(false); setError(""); }}>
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
      <div className="price-actions"><button className="pill primary" disabled={disabled || !plan.counts.remove} onClick={() => run(() => applyPriceBookRemoval(library, plan), `Removed ${plan.counts.remove} line${plan.counts.remove === 1 ? "" : "s"} priced from ${book?.name}. Undo is available.`)}>Remove {plan.counts.remove} line{plan.counts.remove === 1 ? "" : "s"}</button></div>
    </>}
    {last && <div className="price-actions"><p data-last-removal>Last removal: {lastBook?.name ?? "price book"}, {last.lines.length} line{last.lines.length === 1 ? "" : "s"}.</p>
      <button className="pill" disabled={disabled} onClick={() => run(() => undoPriceBookRemoval(library), "Last price book removal undone. The lines are back where they were.")}>Undo last removal</button></div>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
