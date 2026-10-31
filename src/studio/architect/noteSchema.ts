import { z } from "zod";

/**
 * C-12: a note is text placed on a level at a point, optionally with a leader: a line from the text to a point of the drawing it is about, ending in an arrowhead.
 * It lives in this module, not in model.ts, so the model only names it. The ranges here are the limits a note is validated against everywhere (the editor, a backup, an import).
 *
 * heightMm is the height of the letters ON PAPER, in millimetres, so a note reads the same size on a sheet at 1:20 and at 1:100 (absent means NOTE_DEFAULT_HEIGHT_MM).
 */
export const NOTE_MIN_HEIGHT_MM = 1.5;
export const NOTE_MAX_HEIGHT_MM = 25;
export const NOTE_DEFAULT_HEIGHT_MM = 2.5;
export const NOTE_MAX_CHARACTERS = 500;
export const NOTE_MAX_LINES = 10;
/** The shortest leader a note can have, in design millimetres (the same floor a wall, a line and a free dimension have). */
export const NOTE_MIN_LEADER_MM = 1;

const n = z.number().finite().min(-1e6).max(1e6),
  id = z.string().min(1).max(100),
  point = z.tuple([n, n]);

const noteText = z
  .string()
  .max(NOTE_MAX_CHARACTERS, `A note can hold at most ${NOTE_MAX_CHARACTERS} characters.`)
  .refine((t) => t.trim().length > 0, "A note needs some text.")
  .refine((t) => !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(t), "A note's text cannot hold control characters; a line break is allowed.")
  .refine((t) => t.split("\n").length <= NOTE_MAX_LINES, `A note can have at most ${NOTE_MAX_LINES} lines.`);

export const noteSchema = z
  .object({
    id,
    revision: z.number().int().positive(),
    layerId: id.optional(),
    levelId: id,
    /** Where the text is placed: the middle of its first line, in design millimetres. */
    point,
    text: noteText,
    heightMm: z.number().finite().min(NOTE_MIN_HEIGHT_MM).max(NOTE_MAX_HEIGHT_MM).optional(),
    /** The point the leader ends on, with its arrowhead; absent means a note with no leader. */
    leaderTo: point.optional(),
  })
  .strict()
  .refine((note) => !note.leaderTo || Math.hypot(note.leaderTo[0] - note.point[0], note.leaderTo[1] - note.point[1]) >= NOTE_MIN_LEADER_MM, "A note's leader must be at least 1 mm long.");

export type Note = z.infer<typeof noteSchema>;
