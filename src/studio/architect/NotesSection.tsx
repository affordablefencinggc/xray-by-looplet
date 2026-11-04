import { useEffect, useId, useState } from "react";
import type { ArchitectProject, Point } from "./model";
import { NOTE_DEFAULT_HEIGHT_MM, NOTE_MAX_CHARACTERS, NOTE_MAX_HEIGHT_MM, NOTE_MIN_HEIGHT_MM } from "./noteSchema.ts";
import { addNote, changeNote, noteTitle, parseNoteHeight, parseNotePoint } from "./notes.ts";
import "./notesSection.css";

const shownPoint = (point: Point | undefined) => (point ? `${Math.round(point[0] * 1e6) / 1e6},${Math.round(point[1] * 1e6) / 1e6}` : "");

/**
 * C-12 (a) in the right-hand inspector: placed text with an optional leader, typed. A closed "Notes" panel lists the notes on the level (each can be selected) and holds the fields of one note: its text, the height
 * of its letters on paper (empty is 2.5 mm), the point it is placed at and, if it has one, the point its leader ends on, all in millimetres. With no note selected it adds one to the level being drawn; with one
 * selected it shows that note's own values and changes them. Every change is one undo step; a refusal is shown here in words, and what was typed stays in the boxes.
 */
export function NotesSection({ project, selection, levelId, onChange, onSelection, disabled = false, noteTool }: { project: ArchitectProject; selection: readonly string[]; levelId: string; onChange: (next: ArchitectProject) => boolean; onSelection?: (ids: string[]) => void; disabled?: boolean; noteTool?: { armed: boolean; onDraft: (draft: { text: string; height: string }) => void } }) {
  const onLevel = (project.placedNotes ?? []).filter((note) => note.levelId === levelId);
  const picked = selection.length === 1 ? (project.placedNotes ?? []).find((note) => note.id === selection[0]) : undefined;
  const [open, setOpen] = useState(false), [message, setMessage] = useState<{ text: string; revision: number } | null>(null), alertId = useId();
  const [text, setText] = useState(""), [height, setHeight] = useState(""), [place, setPlace] = useState(""), [leader, setLeader] = useState("");
  // The boxes show the selected note's own values, and are blank again when no note is selected.
  useEffect(() => {
    setText(picked?.text ?? ""); setHeight(picked?.heightMm === undefined ? "" : String(picked.heightMm)); setPlace(shownPoint(picked?.point)); setLeader(shownPoint(picked?.leaderTo));
    if (picked) setOpen(true);
  }, [picked?.id, picked?.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setMessage(null), [selection.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  // C-12 (c): the Note tool places the words typed here, so the panel opens when the tool is chosen and reports its text and height as they change.
  const armed = noteTool?.armed ?? false, reportDraft = noteTool?.onDraft;
  useEffect(() => { if (armed) setOpen(true); }, [armed]);
  useEffect(() => { reportDraft?.({ text, height }); }, [text, height, reportDraft]);

  function run(make: () => ArchitectProject, then?: (next: ArchitectProject) => void) {
    let next: ArchitectProject;
    try { next = make(); } catch (failure) { setMessage({ text: failure instanceof Error ? failure.message : String(failure), revision: project.revision }); return; }
    if (onChange(next)) { setMessage(null); then?.(next); } else setMessage({ text: "The change was not made. The reason is shown with the drawing.", revision: project.revision });
  }
  const shownMessage = message && message.revision === project.revision ? message : null;
  const leaderPoint = () => (leader.trim() ? parseNotePoint(leader, "the end of the leader") : null);
  const submit = () => {
    if (picked) run(() => changeNote(project, picked.id, { text, point: parseNotePoint(place, "the place of the note"), heightMm: parseNoteHeight(height) ?? null, leaderTo: leaderPoint() }));
    else run(() => addNote(project, { levelId, point: parseNotePoint(place, "the place of the note"), text, heightMm: parseNoteHeight(height), ...(leader.trim() ? { leaderTo: leaderPoint()! } : {}) }), (next) => {
      const added = next.placedNotes?.at(-1);
      if (added) onSelection?.([added.id]);
    });
  };

  return (
    <details className="arch-notes" data-testid="notes-panel" open={open} onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}>
      <summary>Notes · {onLevel.length} on this level</summary>
      {shownMessage && <p role="alert" id={alertId} className="arch-notes-message">{shownMessage.text} What you typed is still in the boxes.</p>}
      <p>{picked ? "The selected note. Change what you like and press Update note; clear the leader box to remove the leader." : armed ? "Note tool: type the words here, then click on the drawing where they go. Click again to end a leader there, or click the same spot or press Enter to place the note without one." : "Place text, with a leader if you want one, by typing where it goes, or choose the Note tool and click on the drawing. It is added to the level you are drawing."}</p>
      <form className="arch-notes-form" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <label className="arch-field">
          Note text
          <textarea aria-label="Note text" rows={3} maxLength={NOTE_MAX_CHARACTERS} value={text} aria-describedby={shownMessage ? alertId : undefined} onChange={(event) => setText(event.target.value)} />
        </label>
        <label className="arch-field">
          Place at (x,y mm)
          <input type="text" aria-label="Note place" placeholder="4500,1200" value={place} onChange={(event) => setPlace(event.target.value)} />
        </label>
        <label className="arch-field">
          Leader ends at (x,y mm, optional)
          <input type="text" aria-label="Note leader end" placeholder="4500,2600" value={leader} onChange={(event) => setLeader(event.target.value)} />
        </label>
        <label className="arch-field">
          Letter height on paper (mm)
          <input type="text" inputMode="decimal" aria-label="Note letter height" placeholder={String(NOTE_DEFAULT_HEIGHT_MM)} value={height} onChange={(event) => setHeight(event.target.value)} />
        </label>
        <p className="arch-note">From {NOTE_MIN_HEIGHT_MM} to {NOTE_MAX_HEIGHT_MM} mm; empty is {NOTE_DEFAULT_HEIGHT_MM} mm. The letters print this size at any sheet scale.</p>
        <div className="arch-notes-actions">
          <button type="submit" disabled={disabled}>{picked ? "Update note" : "Add note"}</button>
          {picked && onSelection ? <button type="button" className="arch-secondary" onClick={() => onSelection([])}>New note</button> : null}
        </div>
      </form>
      {onLevel.length > 0 && (
        <ul className="arch-notes-list" aria-label="Notes on this level">
          {onLevel.map((note) => (
            <li key={note.id}>
              <button type="button" aria-pressed={picked?.id === note.id} aria-label={`Select note ${noteTitle(note)}`} disabled={!onSelection} onClick={() => onSelection?.([note.id])}>{noteTitle(note)}</button>
              <span>{shownPoint(note.point)}{note.leaderTo ? " with a leader" : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
