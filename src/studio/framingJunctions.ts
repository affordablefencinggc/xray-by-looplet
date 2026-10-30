// Where a junction (another wall meeting this one) cannot take junction studs: on the jack and king studs of an opening. The Python engine refuses the whole framing request
// when one falls there (engine/python/xray/wall_frame.py, validate_openings: "A junction at 0.565 m falls on the studs of Opening 1; move one of them"). This is that rule, so the
// browser can see it before asking. A test reads the Python source and runs the engine's own request check at every edge to keep the two equal.

/** King studs each side of an opening (engine/python/xray/assemblies.py, DEFAULT_WALL_CONFIG "king_studs_per_side"). */
export const KING_STUDS_PER_SIDE = 1;

/** The width of the jack and king studs on each side of an opening (m): the engine's _zone(). */
export function openingStudZoneM(jacksPerSide: number, studDepthM: number): number {
  return (jacksPerSide + KING_STUDS_PER_SIDE) * studDepthM;
}

/**
 * True when the engine would refuse a junction `junctionM` along the wall because it falls on the studs of the opening that starts `openingAtM` along it and is `openingWidthM` wide:
 * from its jack and king studs on one side, less half a stud, to those on the other side, plus half a stud, edges included. Exactly the engine's comparison, with no tolerance.
 */
export function junctionOnOpeningStuds(junctionM: number, openingAtM: number, openingWidthM: number, jacksPerSide: number, studDepthM: number): boolean {
  const zone = openingStudZoneM(jacksPerSide, studDepthM), t = studDepthM;
  const a = openingAtM, b = openingAtM + openingWidthM;
  return a - zone - t / 2 <= junctionM && junctionM <= b + zone + t / 2;
}
