import type { InterruptedSaveNote } from "./interruptedSave.ts";
import "./interruptedSaveNotice.css";

/** Z-10: tells the person, once, that a save was cut short and what was put back. It sits over the page and never moves the layout. */
export function InterruptedSaveNotice({ note, onDismiss }: { note: InterruptedSaveNote; onDismiss: () => void }) {
  const when = new Date(note.startedAt);
  return <section className="interrupted-save-notice" role="status" aria-live="polite" aria-label="Interrupted save recovered" data-interrupted-save={note.restored.kind}>
    <strong>{note.title}</strong>
    <p>{note.body}</p>
    <small>The save started {Number.isNaN(when.getTime()) ? note.startedAt : when.toLocaleString()}. Nothing else was changed.</small>
    <button type="button" className="pill" onClick={onDismiss}>Got it</button>
  </section>;
}
