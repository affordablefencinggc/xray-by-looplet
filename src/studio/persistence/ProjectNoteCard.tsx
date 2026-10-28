import type { ProjectNoteContent } from "./projectNote.ts";

/** A dismissible note over the page: what just happened to a project. Shares the page-notes stack with the interrupted-save note. */
export function ProjectNoteCard({ note, onDismiss }: { note: ProjectNoteContent; onDismiss: () => void }) {
  return <section className="interrupted-save-notice" role="status" aria-live="polite" aria-label="Project note">
    <strong>{note.title}</strong>
    <p>{note.body}</p>
    <button type="button" className="pill" onClick={onDismiss}>Got it</button>
  </section>;
}
