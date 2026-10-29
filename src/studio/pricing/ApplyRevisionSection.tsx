import { useMemo, useState } from "react";
import { applyPriceBookPlan, planPriceBookApply, undoPriceBookApply } from "./priceBookApply.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { quoteRate } from "./quoteRecord.ts";
import { RemovePriceBookSection } from "./RemovePriceBookSection.tsx";

const statusLabel = { change: "Will change", unchanged: "Already on this revision", skipped: "Kept (cannot apply)", "kept-manual": "Kept (manual rate)" } as const;

/** E-06: preview moving priced lines to another revision of one price book, apply it, and undo the last apply. */
export function ApplyRevisionSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const books = library.books.filter(b => !b.archived && b.revisions.length > 1 && library.worksheet.some(w => w.bookId === b.id));
  const [bookId, setBookId] = useState(""), [revision, setRevision] = useState(0), [kept, setKept] = useState<string[]>([]), [previewing, setPreviewing] = useState(false), [error, setError] = useState("");
  const book = books.find(b => b.id === bookId);
  const result = useMemo(() => {
    if (!previewing || !book || !revision) return null;
    try { return { plan: planPriceBookApply(library, { bookId: book.id, revision, manualLineIds: kept }), error: "" }; }
    catch (e) { return { plan: null, error: priceBookError(e) }; }
  }, [previewing, library, book, revision, kept]);
  const plan = result?.plan ?? null;
  const last = library.lastApply;
  const lastBook = last && library.books.find(b => b.id === last.bookId);
  const removal = <RemovePriceBookSection library={library} disabled={disabled} onSave={onSave} />;
  if (!books.length && !last) return <><p className="price-help" data-conditional-hint="apply-revision">Applying a newer revision appears when a price book you have priced from has a newer revision. Import the sheet again and choose "New revision of" that book.</p>{removal}</>;
  const run = (action: () => PriceBookLibrary, message: string) => {
    try { void onSave(action(), message).then(ok => { if (ok) { setPreviewing(false); setKept([]); setError(""); } }); } catch (e) { setError(priceBookError(e)); }
  };
  return <><div className="price-review" aria-label="Apply a price book revision">
    <h3>Apply a price book revision</h3>
    <p className="price-help">Move priced lines to another revision of the same book. Lines are matched by stock code and only change when currency, tax basis and unit agree. Nothing is converted. Review every line, then apply; the last apply can be undone.</p>
    {!!books.length && <div className="price-actions">
      <label>Price book<select value={bookId} onChange={e => { setBookId(e.target.value); setRevision(0); setKept([]); setPreviewing(false); setError(""); }}>
        <option value="">Choose a book</option>{books.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <label>Apply revision<select value={revision || ""} disabled={!book} onChange={e => { setRevision(Number(e.target.value)); setKept([]); setPreviewing(false); }}>
        <option value="">Choose a revision</option>{book?.revisions.map(r => <option key={r.revision} value={r.revision}>Revision {r.revision} · effective {r.metadata.effectiveDate}</option>)}</select></label>
      <button className="pill" disabled={!book || !revision} onClick={() => { setPreviewing(true); setError(""); }}>Preview changes</button>
    </div>}
    {result?.error && <p role="alert">{result.error}</p>}
    {plan && <>
      <p><strong>{plan.counts.change}</strong> will change · {plan.counts.skipped} cannot be applied · {plan.counts.keptManual} manual · {plan.counts.unchanged} already on revision {plan.revision}</p>
      {plan.entries.map(e => <article key={e.lineId} className="price-book-card" data-status={e.status}>
        <h3>{e.stockCode || "No stock code"} · {statusLabel[e.status]}</h3>
        <p>{e.status === "change" ? `Rate ${quoteRate(e.fromRate)} → ${quoteRate(e.toRate!)} (${e.delta!.startsWith("-") ? "" : "+"}${e.delta})` : `Rate stays ${quoteRate(e.fromRate)}`}</p>
        {e.reason && <p className="price-help">{e.reason}</p>}
        {e.status !== "unchanged" && <label className="price-keep"><input type="checkbox" checked={kept.includes(e.lineId)} onChange={ev => setKept(ev.target.checked ? [...kept, e.lineId] : kept.filter(id => id !== e.lineId))} /> Keep this line at its current rate</label>}
      </article>)}
      <div className="price-actions"><button className="pill primary" disabled={disabled || !plan.counts.change} onClick={() => run(() => applyPriceBookPlan(library, plan).library, `Applied revision ${plan.revision} to ${plan.counts.change} line${plan.counts.change === 1 ? "" : "s"}. Undo is available.`)}>Apply to {plan.counts.change} line{plan.counts.change === 1 ? "" : "s"}</button></div>
    </>}
    {last && <div className="price-actions"><p>Last apply: {lastBook?.name ?? "price book"} revision {last.appliedRevision}, {last.lines.length} line{last.lines.length === 1 ? "" : "s"}.</p>
      <button className="pill" disabled={disabled} onClick={() => run(() => undoPriceBookApply(library), "Last price book apply undone. Previous rates restored.")}>Undo last apply</button></div>}
    {error && <p role="alert">{error}</p>}
  </div>{removal}</>;
}
