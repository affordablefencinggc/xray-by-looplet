import { useRef, useState } from "react";
import { priceBookError, resolvePricedLine, type PriceBookLibrary } from "../pricing/priceBooks.ts";
import { PROCUREMENT_ATTRIBUTES, PROCUREMENT_ATTRIBUTE_LABELS } from "../pricing/procurement.ts";
import { acceptedMatchPriceLink } from "./acceptedMatchPriceLink.ts";
import { acceptedMatchPricingAvailable, previewAcceptedMatchPrice, priceAcceptedMatch } from "./acceptedMatchPricing.ts";

type Props = {
  library: PriceBookLibrary;
  disabled: boolean;
  onSave: (library: PriceBookLibrary, message: string) => Promise<boolean>;
};
type Preview = ReturnType<typeof previewAcceptedMatchPrice>;

export function AcceptedMatchPriceReview({ preview, disabled, onAdd }: { preview: Preview; disabled: boolean; onAdd: () => void }) {
  const { match, item, book, revision, row, amount } = preview;
  const attributes = PROCUREMENT_ATTRIBUTES.filter(field => item.attributes[field] || match.offered[field]);
  return <div className="price-review" data-accepted-match-preview={match.id}>
    <h4>{item.description}</h4>
    <p><strong>{row.description}</strong>{row.stockCode ? ` / ${row.stockCode}` : ""}</p>
    <p className="price-help">{revision.metadata.supplier} / {book.name}, revision {match.bookRevision} / {revision.source.fileName}, row {match.sourceLine}. Checked by {match.matchedBy} on <time dateTime={match.matchedAt}>{match.matchedAt.slice(0, 10)}</time>.</p>
    <table className="price-match-table" aria-label="Accepted product requirements">
      <thead><tr><th scope="col">Requirement</th><th scope="col">Requested</th><th scope="col">Supplier states</th></tr></thead>
      <tbody>{attributes.map(field => <tr key={field}><th scope="row">{PROCUREMENT_ATTRIBUTE_LABELS[field]}</th><td>{item.attributes[field] ?? "Any"}</td><td>{match.offered[field] ?? "Not stated"}</td></tr>)}
        <tr><th scope="row">Unit</th><td>{item.unit}</td><td>{row.unit}</td></tr>
      </tbody>
    </table>
    <p className="price-amount">{item.quantity} {item.unit} at {revision.metadata.currency} {row.rate} per {row.unit} = <strong>{revision.metadata.currency} {amount}</strong>. Tax basis {revision.metadata.taxBasis}.</p>
    <div className="price-actions"><button type="button" className="pill primary" disabled={disabled} onClick={onAdd}>Add matched priced line</button></div>
  </div>;
}

export function AcceptedMatchPriceSection({ library, disabled, onSave }: Props) {
  const [matchId, setMatchId] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  if (!acceptedMatchPricingAvailable() || !library.procurement?.matches.length) return null;

  const { items, matches } = library.procurement;
  const itemsById = new Map(items.map(item => [item.id, item]));
  const matchesById = new Map(matches.map(match => [match.id, match]));
  const booksById = new Map(library.books.map(book => [book.id, book]));
  const priced = library.worksheet.flatMap(line => {
    const link = acceptedMatchPriceLink(line);
    if (!link) return [];
    const match = matchesById.get(link.matchId);
    const item = itemsById.get(link.itemId);
    if (!match || !item || match.itemId !== item.id) return [];
    return [{ line, match, item }];
  });
  const pricedItems = new Set(priced.map(({ item }) => item.id));
  const choices = matches.filter(match => !match.substitution && !pricedItems.has(match.itemId));
  if (!choices.length && !priced.length) return null;

  const selected = choices.find(match => match.id === matchId);
  let preview: Preview | null = null;
  let refusal = "";
  if (selected) {
    try { preview = previewAcceptedMatchPrice(library, selected.id); }
    catch (error) { refusal = priceBookError(error); }
  }

  async function addLine() {
    if (!preview || disabled || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const next = priceAcceptedMatch(library, preview.match.id);
      const saved = await onSave(next, `Added the matched priced line for ${preview.item.description}.`);
      if (saved) setMatchId("");
      else setSaveError("The matched priced line could not be saved. Review the worksheet save details.");
    } catch (error) { setSaveError(priceBookError(error)); }
    finally { inFlight.current = false; setSaving(false); }
  }

  return <section aria-label="Price an accepted match" className="price-rfqs" style={{ overflowWrap: "anywhere" }}>
    <h3>Price an accepted match</h3>
    {!!choices.length && <div className="price-fields">
      <label className="price-wide">Accepted product match<select name="acceptedMatchId" disabled={disabled || saving} value={selected?.id ?? ""} onChange={event => { setMatchId(event.target.value); setSaveError(""); }}>
        <option value="">Choose an accepted match</option>
        {choices.map(match => <option key={match.id} value={match.id}>{itemsById.get(match.itemId)?.description} / {booksById.get(match.bookId)?.name}, revision {match.bookRevision}, row {match.sourceLine}</option>)}
      </select></label>
    </div>}
    {refusal && <p role="alert">{refusal}</p>}
    {preview && <AcceptedMatchPriceReview preview={preview} disabled={disabled || saving} onAdd={() => { void addLine(); }} />}
    {saveError && <p role="alert">{saveError}</p>}
    {priced.map(({ line, match, item }) => {
      const resolved = resolvePricedLine(library, line);
      return <p className="price-help" key={line.id} data-priced-match-id={match.id} data-priced-request-id={item.id} data-priced-line-id={line.id}>
        <strong>{item.description}</strong> priced from {resolved.row.description}. {line.quantity} {item.unit} / {resolved.revision.metadata.currency} {resolved.amount}. {resolved.book.name}, revision {line.bookRevision}, row {line.sourceLine}. Checked by {match.matchedBy}.
      </p>;
    })}
  </section>;
}
