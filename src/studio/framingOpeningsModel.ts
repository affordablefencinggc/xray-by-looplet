// What the framing did differently from the drawing at openings, said where the person sees it without opening anything: the openings it could not frame through (their head plus the
// lintel would stand over the studs) and the junctions it left without junction studs (they fall on an opening's studs). The sentences are the framing notes' own; this only
// picks them out and counts them.
import type { FramingNote } from "./traceFraming.ts";

export interface FramingOpeningItem { about: "opening" | "junction"; text: string }

/** The notes that name an opening or a junction, in the order the framing made them. */
export function framingOpeningsItems(notes: readonly FramingNote[]): FramingOpeningItem[] {
  return notes.flatMap((note) => (note.about ? [{ about: note.about, text: note.text }] : []));
}

export function framingOpeningsHeading(items: readonly FramingOpeningItem[]): string {
  const openings = items.filter((item) => item.about === "opening").length, junctions = items.length - openings;
  const parts = [
    openings ? `${openings} opening${openings === 1 ? "" : "s"} not framed through` : "",
    junctions ? `${junctions} junction${junctions === 1 ? "" : "s"} without junction studs` : "",
  ].filter(Boolean);
  return `Openings and junctions framed differently from the drawing (${items.length}): ${parts.join(", ")}`;
}
