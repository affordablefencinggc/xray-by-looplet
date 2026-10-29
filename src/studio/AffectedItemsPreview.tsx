import "./affectedItemsPreview.css";

/** One thing a bulk action would change: its id, the words that name it, and what would happen to it. */
export type AffectedPreviewItem = { id: string; label: string; detail?: string };

/**
 * U-10: the preview every bulk action shows before it applies. It lists what the action will change (the ids and the words that name each thing, and what happens to it), counts them, says why
 * the action cannot be applied when the design refuses it, and offers Apply and Cancel. Nothing has changed while it is shown: Apply does the work, Cancel leaves everything as it was. The
 * drawing editor uses it for batch edits and batch deletes; the takeoff screens use the same component for theirs.
 */
export function AffectedItemsPreview({
  title,
  items,
  notes = [],
  refusal = null,
  applyLabel = "Apply",
  onApply,
  onCancel,
}: {
  title: string;
  items: readonly AffectedPreviewItem[];
  /** Plain sentences under the list (what stays as it is, what else follows). */
  notes?: readonly string[];
  /** The reason the action cannot be applied, in words, or null. */
  refusal?: string | null;
  applyLabel?: string;
  onApply: () => void;
  onCancel: () => void;
}) {
  const count = items.length;
  return (
    <section className="affected-preview" role="group" aria-label="Affected items preview" data-testid="affected-items-preview" data-count={count}>
      <h3>{title}</h3>
      <p className="affected-preview-count" role="status">
        {count === 0 ? "Nothing would change." : `${count} ${count === 1 ? "item" : "items"} will change. Nothing has changed yet.`}
      </p>
      {count > 0 && (
        <ul className="affected-preview-list" aria-label="Items that will change">
          {items.map((item) => (
            <li key={item.id} data-id={item.id}>
              <code className="affected-preview-id">{item.id.slice(0, 8)}</code> <b>{item.label}</b>
              {item.detail ? <span className="affected-preview-detail"> {item.detail}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {notes.map((note) => (
        <p key={note} className="affected-preview-note">{note}</p>
      ))}
      {refusal ? <p role="alert" className="affected-preview-refusal">{refusal}</p> : null}
      <div className="affected-preview-actions">
        <button type="button" onClick={onApply} disabled={Boolean(refusal) || count === 0}>{applyLabel}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  );
}
