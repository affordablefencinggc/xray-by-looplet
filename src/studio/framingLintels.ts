// The lintel an opening takes, by its width: the builder-supplied table the Python engine frames with (engine/python/xray/assemblies.py, DEFAULT_WALL_CONFIG
// "lintel_span_table" and "engineered_lintel_depth_m"). The engine owns it; this copy lets the browser see, before asking, that an opening's head plus its lintel
// would stand taller than the studs, which the engine refuses (wall_frame.validate_openings). A test reads the Python source and keeps the two equal.
// Not checked against AS 1684 or an engineer: the sizes are the table's.

/** [widest span it covers (m), lintel depth (m)], narrowest first. */
export const LINTEL_SPAN_TABLE: readonly (readonly [number, number])[] = [[1.2, 0.14], [1.8, 0.19], [2.4, 0.24], [3.6, 0.29], [4.8, 0.3]];
/** Past the table an opening's lintel is flagged as engineered and drawn this deep. */
export const ENGINEERED_LINTEL_DEPTH_M = 0.3;

/** The lintel depth the engine gives an opening this wide (metres), exactly as lintel_for() picks it. */
export function lintelDepthM(widthM: number): number {
  for (const [span, depth] of LINTEL_SPAN_TABLE) if (widthM <= span + 1e-9) return depth;
  return ENGINEERED_LINTEL_DEPTH_M;
}

/** True when the engine would refuse this opening on a wall with studs `studHeightM` tall: its head plus its lintel stands above them. Heads and widths as sent (metres). */
export function lintelTooTall(headM: number, widthM: number, studHeightM: number): boolean {
  return headM + lintelDepthM(widthM) > studHeightM + 1e-9;
}
