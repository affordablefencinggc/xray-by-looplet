/**
 * A short note about something that just happened to a project (a copy was made, and what it did and did not carry).
 * The project dialog closes when a copy opens, so a message shown inside the dialog is never read; the page host shows
 * this one instead. Dotted event name: it is a message, not a stored key family.
 */
export const PROJECT_NOTE_EVENT = "xray.project-note";
export type ProjectNoteContent = { title: string; body: string };
const MAX_BODY = 1200;

export function announceProjectNote(note: ProjectNoteContent, target: Pick<EventTarget, "dispatchEvent"> = window) {
  target.dispatchEvent(new CustomEvent(PROJECT_NOTE_EVENT, { detail: note }));
}

export function noteFromEvent(event: Event): ProjectNoteContent | null {
  const detail = (event as CustomEvent<unknown>).detail as Partial<ProjectNoteContent> | null | undefined;
  if (!detail || typeof detail !== "object" || typeof detail.title !== "string" || typeof detail.body !== "string") return null;
  const body = detail.body.length > MAX_BODY ? `${detail.body.slice(0, MAX_BODY - 3)}...` : detail.body;
  return { title: detail.title.slice(0, 120), body };
}
