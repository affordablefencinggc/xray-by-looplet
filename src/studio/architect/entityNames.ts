import type { ArchitectProject } from "./model.ts";

/**
 * What the drawing tools call a new roof, slab, door, window or grid line. Each counts up from the number of its kind and stops at the first name that nothing in the design carries, as a new wall does (R-11):
 * with Roof 1 and Roof 2 drawn and Roof 1 deleted, the next roof is Roof 3, never a second Roof 2.
 */

/** "Roof N" or "Slab N". Every wall, slab and roof counts as taken, so a slab someone renamed "Roof 2" is not repeated by a roof either. */
export function unusedBoundaryName(p: ArchitectProject, kind: "roof" | "slab"): string {
  const taken = new Set([...p.walls, ...p.slabs, ...p.roofs].map((item) => item.name));
  const word = kind === "roof" ? "Roof " : "Slab ";
  let n = (kind === "roof" ? p.roofs : p.slabs).length + 1;
  while (taken.has(word + n)) n++;
  return word + n;
}

/** "D01" for a door, "W01" for a window: two digits, counted per kind, the first mark that no door or window carries. The design asks marks to be unique whatever their case, so "d03" holds "D03". */
export function unusedOpeningTag(p: ArchitectProject, kind: "door" | "window"): string {
  const taken = new Set(p.openings.map((o) => o.tag.toLowerCase()));
  const mark = (n: number) => (kind === "door" ? "D" : "W") + String(n).padStart(2, "0");
  let n = p.openings.filter((o) => o.kind === kind).length + 1;
  while (taken.has(mark(n).toLowerCase())) n++;
  return mark(n);
}

/** The next grid label on an axis: A, B, C, ... (AA after Z) for vertical lines, 1, 2, 3, ... for horizontal ones; the first from the number of lines on that axis that no grid line carries. */
export function unusedGridLabel(p: ArchitectProject, axis: "x" | "y"): string {
  const taken = new Set(p.grids.map((g) => g.label));
  const label = (i: number) => {
    if (axis === "y") return String(i + 1);
    let letters = "";
    for (let k = i + 1; k > 0; k = Math.floor((k - 1) / 26)) letters = String.fromCharCode(65 + ((k - 1) % 26)) + letters;
    return letters;
  };
  let i = p.grids.filter((g) => g.axis === axis).length;
  while (taken.has(label(i))) i++;
  return label(i);
}
