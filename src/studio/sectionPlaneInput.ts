/** The farthest a section plane can sit from the model's origin, in either direction. modelSection.ts refuses a position beyond it, and so must the field that takes the number. */
export const SECTION_PLANE_LIMIT = 1e12;

export type PlaneOffsetCheck = { ok: true; offset: number } | { ok: false; message: string };

const written = (value: number) => value.toLocaleString("en-US", { useGrouping: true, maximumFractionDigits: 0 });

/**
 * Check a position typed into "Section plane position" before it goes into the section. A position the section cannot hold is not passed on (modelSection.ts would throw):
 * the person gets a plain sentence, and the cut stays where it was.
 */
export function checkPlaneOffset(value: number, units = "model units"): PlaneOffsetCheck {
  if (!Number.isFinite(value)) return { ok: false, message: "Enter the plane position as a number. The cut is unchanged." };
  if (Math.abs(value) > SECTION_PLANE_LIMIT) return { ok: false, message: `The plane position can be at most ${written(SECTION_PLANE_LIMIT)} ${units} either way. The cut is unchanged.` };
  return { ok: true, offset: value };
}
