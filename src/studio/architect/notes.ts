import { revise, uuid, type ArchitectProject, type Point } from "./model.ts";
import { NOTE_DEFAULT_HEIGHT_MM, NOTE_MAX_HEIGHT_MM, NOTE_MIN_HEIGHT_MM, type Note } from "./noteSchema.ts";

/**
 * C-12: placed text with an optional leader. This module is what the drawing, the selection and the editor ask: how big a note's letters are, where its lines and its leader are, how
 * a typed point reads, and how a note is added to or changed in a design. Nothing here draws or stores anything itself.
 */

/** The editor draws its text in design millimetres sized for a 1:50 sheet (a room name is 190 mm, which is 3.8 mm of paper at 1:50); a note's paper height is turned into design millimetres at that scale. */
export const NOTE_REFERENCE_SCALE = 50;
/** The distance from one line of a note to the next, as a multiple of the letter size. */
export const NOTE_LINE_SPACING = 1.25;
/** The arrowhead of a leader: its wings are this long (as a multiple of the letter size) and this many degrees either side of the leader. */
export const NOTE_ARROW_LENGTH = 0.9;
export const NOTE_ARROW_DEGREES = 25;

/** The height of a note's letters on paper, in millimetres. */
export const noteHeightMm = (note: Pick<Note, "heightMm">): number => note.heightMm ?? NOTE_DEFAULT_HEIGHT_MM;
/**
 * The size of a note's letters in design millimetres at a drawing scale (the 50 of 1:50): its paper height times the scale. With no scale it is the size the editor draws, at the reference scale;
 * a sheet viewport asks for its own scale (C-12 b), so the letters are as tall on paper at 1:50, 1:100 and 1:200.
 */
export const noteSize = (note: Pick<Note, "heightMm">, scale: number = NOTE_REFERENCE_SCALE): number => noteHeightMm(note) * scale;

/** The drawing scale a DXF is written for: the project's sheet scale (the 50 of 1:50), or the reference scale when that cannot be read. */
export const dxfNoteScale = (p: Pick<ArchitectProject, "sheet">): number => {
  const scale = Number(p.sheet?.scale);
  return Number.isFinite(scale) && scale > 0 ? scale : NOTE_REFERENCE_SCALE;
};

/** The lines of a note and where each is drawn: the first at the note's point, the rest below it. */
export function noteLines(note: Pick<Note, "text" | "point" | "heightMm">, scale: number = NOTE_REFERENCE_SCALE): { text: string; at: Point }[] {
  const size = noteSize(note, scale);
  return note.text.split("\n").map((text, i) => ({ text, at: [note.point[0], note.point[1] + i * size * NOTE_LINE_SPACING] as Point }));
}

/** A note's leader: from the note's point to the point it is about, and the two wings of the arrowhead at that point; null when the note has no leader. */
export function leaderGeometry(note: Pick<Note, "point" | "leaderTo" | "heightMm">, scale: number = NOTE_REFERENCE_SCALE): { from: Point; to: Point; wings: [Point, Point] } | null {
  if (!note.leaderTo) return null;
  const from = note.point, to = note.leaderTo;
  const length = Math.hypot(from[0] - to[0], from[1] - to[1]);
  if (length === 0) return null;
  const back: Point = [(from[0] - to[0]) / length, (from[1] - to[1]) / length], head = noteSize(note, scale) * NOTE_ARROW_LENGTH, turn = (NOTE_ARROW_DEGREES * Math.PI) / 180;
  const wing = (angle: number): Point => [to[0] + head * (back[0] * Math.cos(angle) - back[1] * Math.sin(angle)), to[1] + head * (back[0] * Math.sin(angle) + back[1] * Math.cos(angle))];
  return { from, to, wings: [wing(turn), wing(-turn)] };
}

/** A point typed as "x,y" in millimetres (spaces allowed); throws with the words to show when it cannot be read. */
export function parseNotePoint(entry: string, what: string): Point {
  const parts = entry.trim().split(/\s*,\s*/);
  if (!entry.trim() || parts.length !== 2 || parts.some((part) => part === "" || !Number.isFinite(Number(part)))) throw Error(`Give ${what} as two numbers in millimetres, for example 4500,1200.`);
  const point: Point = [Number(parts[0]), Number(parts[1])];
  if (point.some((v) => Math.abs(v) > 1e6)) throw Error(`${what[0]!.toUpperCase()}${what.slice(1)} can be at most 1,000,000 mm from the origin.`);
  return point;
}

/** A height typed in millimetres on paper; an empty entry means the default. Throws with the words to show when it is not allowed. */
export function parseNoteHeight(entry: string): number | undefined {
  if (!entry.trim()) return undefined;
  const value = Number(entry);
  if (!Number.isFinite(value) || value < NOTE_MIN_HEIGHT_MM || value > NOTE_MAX_HEIGHT_MM) throw Error(`Give the letter height on paper as a number from ${NOTE_MIN_HEIGHT_MM} to ${NOTE_MAX_HEIGHT_MM} mm, or leave it empty for ${NOTE_DEFAULT_HEIGHT_MM} mm.`);
  return value;
}

export type NoteInput = { levelId: string; point: Point; text: string; heightMm?: number; leaderTo?: Point };

/** The design with one more note on a level. The text is kept as typed apart from blank space at its ends; a refused note throws the model's own words. */
export function addNote(project: ArchitectProject, input: NoteInput): ArchitectProject {
  const note: Note = { id: uuid(), revision: 1, levelId: input.levelId, point: input.point, text: input.text.trim(), ...(input.heightMm !== undefined ? { heightMm: input.heightMm } : {}), ...(input.leaderTo ? { leaderTo: input.leaderTo } : {}) };
  return revise(project, { ...structuredClone(project), placedNotes: [...(project.placedNotes ?? []), note] });
}

export type NoteChange = { text?: string; point?: Point; heightMm?: number | null; leaderTo?: Point | null };

/** The design with one note changed: null removes the height (back to the default) or the leader. A note that is not in the design throws. */
export function changeNote(project: ArchitectProject, id: string, change: NoteChange): ArchitectProject {
  if (!(project.placedNotes ?? []).some((note) => note.id === id)) throw Error("That note is not in the design.");
  const next = structuredClone(project);
  next.placedNotes = (next.placedNotes ?? []).map((note) => {
    if (note.id !== id) return note;
    const out: Note = { ...note };
    if (change.text !== undefined) out.text = change.text.trim();
    if (change.point) out.point = change.point;
    if (change.heightMm === null) delete out.heightMm; else if (change.heightMm !== undefined) out.heightMm = change.heightMm;
    if (change.leaderTo === null) delete out.leaderTo; else if (change.leaderTo) out.leaderTo = change.leaderTo;
    return out;
  });
  return revise(project, next);
}

/** The first line of a note, cut to a length a list can show. */
export function noteTitle(note: Pick<Note, "text">, limit = 32): string {
  const first = note.text.split("\n")[0]!.trim();
  return first.length > limit ? `${first.slice(0, limit - 1)}…` : first;
}
