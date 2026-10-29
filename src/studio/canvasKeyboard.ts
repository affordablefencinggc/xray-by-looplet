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

/*
 * U-05 on the Design plan. The cross-hair is a drawing point in millimetres, so zooming or panning keeps it on the same spot of the
 * design. A key step is in screen pixels and becomes millimetres through the plan's current screen transform (the SVG's screen
 * matrix: scale a, d and offset e, f), and the cross-hair never leaves the visible plan.
 */
export type PlanTransform = { a: number; d: number; e: number; f: number };
export type PlanBox = { left: number; top: number; width: number; height: number };
type PlanPoint = readonly [number, number];

export function planToScreen(point: PlanPoint, m: PlanTransform): { clientX: number; clientY: number } {
  return { clientX: m.a * point[0] + m.e, clientY: m.d * point[1] + m.f };
}

export function stepPlanPoint(point: PlanPoint | null, dx: number, dy: number, m: PlanTransform, box: PlanBox): [number, number] {
  const on = point ? { x: m.a * point[0] + m.e - box.left, y: m.d * point[1] + m.f - box.top } : null;
  const next = moveCursor(on, dx, dy, box);
  return [(box.left + next.x - m.e) / m.a, (box.top + next.y - m.f) / m.d];
}

const DESIGN_SNAP_WORDS: Record<string, string> = {
  endpoint: "an end point", midpoint: "a midpoint", center: "a centre", intersection: "an intersection",
  perpendicular: "a perpendicular foot", tangent: "a tangent point", extension: "an extension line",
};
/** Millimetres to a tenth, without a trailing ".0": 1200 says "1200", 10.25 says "10.3". */
const mm = (value: number) => String(Math.round(value * 10) / 10 || 0);

/** What a screen reader hears (and the Design status bar shows) after each move or Enter on the Design plan. */
export function describeDesignCursor(input: { point: PlanPoint; snapKind?: string | null; anchor?: PlanPoint | null; head?: string }): string {
  const where = `Cross-hair at X ${mm(input.point[0])}, Y ${mm(input.point[1])} mm`;
  const snap = input.snapKind ? `, snapped to ${DESIGN_SNAP_WORDS[input.snapKind] ?? "a point"}` : "";
  const from = input.anchor ? `. ${mm(Math.hypot(input.point[0] - input.anchor[0], input.point[1] - input.anchor[1]))} mm from the last point` : "";
  return `${input.head ? `${input.head} ` : ""}${where}${snap}${from}.`;
}

export type DesignPlacementState = { revision: number; anchor: PlanPoint | null; boundaryPoints: number; error: string | null; selection: string };

/** What an Enter on the Design plan did, read from the state before and after it, so nothing is announced that did not happen. */
export function designPlacementHead(tool: { name: string; selecting: boolean }, before: DesignPlacementState, after: DesignPlacementState, placedLength: number | null): string {
  if (tool.selecting) return after.selection ? `Selected: ${after.selection}.` : "Nothing selected.";
  if (after.revision > before.revision) return placedLength !== null ? `${tool.name} added, ${mm(placedLength)} mm long.` : `${tool.name} added.`;
  if (after.boundaryPoints > before.boundaryPoints)
    return `Boundary point ${after.boundaryPoints} placed.${after.boundaryPoints >= 3 ? " Enter again finishes the boundary." : ""}`;
  if (after.anchor && !before.anchor) return "Start point placed.";
  if (after.error) return `Not placed: ${after.error}`;
  return "Nothing was placed.";
}

export const KEYBOARD_DESIGN_HELP = "With the plan focused: arrow keys move a cross-hair (Shift for larger steps, Alt for one pixel). Enter places a point there as a click would; in Select it selects what is under the cross-hair, and Shift+Enter adds it. Escape removes the cross-hair and ends the drawing in progress.";
