/**
 * U-05: keyboard point placement on a plan canvas. With the canvas focused, the arrow keys move a visible cross-hair (Shift for a
 * larger step, Alt for a single pixel), Enter places a point at the cross-hair exactly as a click there would, and Escape takes the
 * cross-hair away. There is no separate mode: this works whenever the canvas has focus. These are the pure parts; the canvas
 * component turns a placement into the same pointer press a click makes, so snapping and every placement rule apply unchanged.
 */
export const KEYBOARD_STEP_PX = 4;
export const KEYBOARD_LARGE_STEP_PX = 40;
export const KEYBOARD_FINE_STEP_PX = 1;

export type CanvasCursor = { x: number; y: number };
export type KeyboardIntent =
  | { kind: "move"; dx: number; dy: number }
  | { kind: "place" }
  | { kind: "cancel" }
  | { kind: "none" };

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** What a key does on a focused canvas. Enter places only when the cross-hair has moved since the last point it placed, so a second
 * Enter on the same spot is left to the studio's own Enter (which finishes the shape), the same as a mouse user pressing Enter. */
export function keyboardIntent(key: { key: string; shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean },
  state: { cursor: CanvasCursor | null; movedSincePlace: boolean; placementActive: boolean }): KeyboardIntent {
  if (key.ctrlKey || key.metaKey) return { kind: "none" };
  const arrow = ARROWS[key.key];
  if (arrow) {
    const step = key.altKey ? KEYBOARD_FINE_STEP_PX : key.shiftKey ? KEYBOARD_LARGE_STEP_PX : KEYBOARD_STEP_PX;
    return { kind: "move", dx: arrow[0] * step, dy: arrow[1] * step };
  }
  if (key.key === "Enter" && state.cursor && state.movedSincePlace && state.placementActive) return { kind: "place" };
  if (key.key === "Escape" && state.cursor) return { kind: "cancel" };
  return { kind: "none" };
}

/** The cross-hair starts in the middle of the canvas and never leaves it. */
export function moveCursor(cursor: CanvasCursor | null, dx: number, dy: number, size: { width: number; height: number }): CanvasCursor {
  const start = cursor ?? { x: Math.round(size.width / 2), y: Math.round(size.height / 2) };
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), Math.max(max - 1, 0));
  return { x: clamp(start.x + dx, size.width), y: clamp(start.y + dy, size.height) };
}

const SNAP_WORDS: Record<string, string> = {
  vertex: "a corner", midpoint: "a midpoint", markup: "one of your points", endpoint: "a line end", intersection: "an intersection",
  perpendicular: "a perpendicular foot", nearest: "the nearest point on a line",
};

/** The sentence a screen reader hears (and the caption shows) after each move or placement. Lengths are in metres only when a
 * scale is locked; otherwise they are drawing units, said as such. */
export function describeCursor(input: {
  point: { x: number; y: number }; snapKind?: string | null; snapped: boolean;
  metresPerUnit: number | null; lastPoint: { x: number; y: number } | null;
  /** T-02: a sheet locked with separate scales across (x) and down (y); the distance said then uses each axis. */
  axisScales?: { x: number; y: number } | null;
  purpose: "calibration" | "measure"; pointsSoFar: number; placed?: boolean;
}): string {
  const where = `Cross-hair at ${input.point.x.toFixed(1)}, ${input.point.y.toFixed(1)} on the drawing`;
  const snap = input.snapped ? `, snapped to ${SNAP_WORDS[input.snapKind ?? ""] ?? "a point"}` : "";
  const distance = (from: { x: number; y: number }) => {
    const dx = input.point.x - from.x, dy = input.point.y - from.y;
    if (input.metresPerUnit && input.axisScales) return `${Math.hypot(dx * input.axisScales.x, dy * input.axisScales.y).toFixed(2)} m`;
    const value = Math.hypot(dx, dy);
    return input.metresPerUnit ? `${(value * input.metresPerUnit).toFixed(2)} m` : `${value.toFixed(1)} drawing units`;
  };
  const from = input.lastPoint ? `. ${distance(input.lastPoint)} from the last point` : "";
  const head = input.placed
    ? input.purpose === "calibration" ? `Calibration point ${input.pointsSoFar} of 2 placed. ` : `Point ${input.pointsSoFar} placed. `
    : "";
  return `${head}${where}${snap}${from}.`;
}

export const KEYBOARD_CANVAS_HELP = "With the plan focused: arrow keys move a cross-hair (Shift for larger steps, Alt for one pixel), Enter places a point there as a click would, Enter again finishes, Escape cancels.";
