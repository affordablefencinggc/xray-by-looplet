// Geometry of the synthetic T-02 sheet, in PDF points, shared by the generator and the harness. Expected figures are computed here, never read from the app.
// The sheet stands for a scan stretched 3% down the page: a 5.00 m x 5.00 m room spans 200 pt across but 206 pt down.
export const PAGE = { w: 1191, h: 842 };
export const ROOM_M = 5;
export const ACROSS_PT = 200, DOWN_PT = 206;
export const M_PER_PT_ACROSS = ROOM_M / ACROSS_PT, M_PER_PT_DOWN = ROOM_M / DOWN_PT;
export const OUTER = [[300, 250], [300 + ACROSS_PT, 250], [300 + ACROSS_PT, 250 + DOWN_PT], [300, 250 + DOWN_PT]];
export const DIM_ACROSS = [[300, 200], [300 + ACROSS_PT, 200]];
export const DIM_DOWN = [[250, 250], [250, 250 + DOWN_PT]];
export const DIAGONAL = [OUTER[0], OUTER[2]];
export function expected() {
  const one = (scale) => ({ diagonalM: Math.hypot(ACROSS_PT, DOWN_PT) * scale, areaM2: ACROSS_PT * DOWN_PT * scale * scale, perimeterM: 2 * (ACROSS_PT + DOWN_PT) * scale });
  return {
    // Both scales: what the room really is.
    diagonalM: Math.hypot(ACROSS_PT * M_PER_PT_ACROSS, DOWN_PT * M_PER_PT_DOWN),
    areaM2: ACROSS_PT * M_PER_PT_ACROSS * DOWN_PT * M_PER_PT_DOWN,
    perimeterM: 2 * (ACROSS_PT * M_PER_PT_ACROSS + DOWN_PT * M_PER_PT_DOWN),
    // One scale either way: what choosing one reference would have given.
    acrossOnly: one(M_PER_PT_ACROSS),
    downOnly: one(M_PER_PT_DOWN),
    stretch: M_PER_PT_ACROSS / M_PER_PT_DOWN - 1,
  };
}
