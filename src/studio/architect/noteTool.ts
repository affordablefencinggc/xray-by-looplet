import { distance, type ArchitectProject, type Point } from "./model.ts";
import { addNote, parseNoteHeight } from "./notes.ts";
import { noteSchema } from "./noteSchema.ts";
import { currentLayerOf, placeOnCurrentLayer } from "./drawingLayers.ts";

/**
 * C-12 (c): the Note tool places a note by clicking. The words are typed in the Notes panel first (the same text and letter height boxes the panel adds a note from); the first click on the drawing puts
 * the text there and a second click puts the end of its leader, with its arrowhead. A second click on the same spot (a double click), or Enter, places the note with no leader. This module is what the
 * workspace asks: whether the words can be placed, the note that two clicks make, and what to tell the person at each step. It stores nothing itself.
 */

/** A second click nearer than this to the first (design millimetres) is the same spot, not a leader: a double click places the note on its own. */
export const NOTE_SAME_SPOT_MM = 50;

/** What the Notes panel holds while no note is selected: the text and the letter height as typed (an empty height is the default). */
export type NoteDraft = { text: string; height: string };

/** Throws, in the words the person is shown, when the typed text or height cannot be placed; the same words the panel's Add note gives. */
export function checkNoteDraft(draft: NoteDraft): void {
  const height = parseNoteHeight(draft.height);
  const text = draft.text.trim();
  const found = noteSchema.safeParse({ id: "check", revision: 1, levelId: "check", point: [0, 0], text, ...(height !== undefined ? { heightMm: height } : {}) });
  if (!found.success) throw Error(found.error.issues[0]?.message ?? "That note cannot be placed.");
}

/**
 * The design with the note two clicks make, and the note's id. The note is placed on the level and on the layer being drawn on, like every other drawn object. `second` is the second click, or null for
 * none; one at or nearer than NOTE_SAME_SPOT_MM to the first places the note without a leader. A refused text or height throws and nothing is placed.
 */
export function placeNoteFromClicks(project: ArchitectProject, levelId: string, draft: NoteDraft, first: Point, second: Point | null, layerId?: string): { draft: ArchitectProject; id: string } {
  checkNoteDraft(draft);
  const leaderTo = second && distance(first, second) > NOTE_SAME_SPOT_MM ? second : undefined;
  const height = parseNoteHeight(draft.height);
  const added = addNote(project, { levelId, point: first, text: draft.text, ...(height !== undefined ? { heightMm: height } : {}), ...(leaderTo ? { leaderTo } : {}) });
  const id = added.placedNotes!.at(-1)!.id;
  return { draft: layerId ? placeOnCurrentLayer(project, added, currentLayerOf(project, layerId)) : added, id };
}

/** The line shown beside the tool: what to do next. */
export function noteToolHint(step: "text" | "first" | "second"): string {
  if (step === "text") return "Type the note in the Notes panel, then click where it goes";
  if (step === "first") return "Click where the note goes";
  return "Click where the leader ends, or click the same spot or press Enter to place the note without one · Esc cancels";
}
