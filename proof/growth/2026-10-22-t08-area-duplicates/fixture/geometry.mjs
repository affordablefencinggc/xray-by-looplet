// Geometry of the synthetic T-08 sheet, in PDF points, shared by the generator and the harness. Expected areas are computed here, never read from the app.
export const PAGE = { w: 1191, h: 842 };
export const BAR_PT = 400, BAR_Y = 110, BAR_M = 10;
export const M_PER_PT = BAR_M / BAR_PT;
export const OUTER = [[200, 180], [600, 180], [600, 480], [200, 480]];
export const OPENING_A = [[260, 240], [300, 240], [300, 280], [260, 280]];   // 40 x 40 pt = 1 m x 1 m
export const OPENING_B = [[400, 300], [460, 300], [460, 340], [400, 340]];   // 60 x 40 pt = 1.5 m x 1 m
export const REFUSED = {
  overlapsA: [[280, 255], [330, 255], [330, 305], [280, 305]],
  crossesOutline: [[560, 400], [640, 400], [640, 440], [560, 440]],
  outsideOutline: [[650, 400], [700, 400], [700, 440], [650, 440]],
};
export const BOWTIE = [[660, 200], [760, 300], [760, 200], [660, 300]];
const ringArea = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
export function expected() {
  const m2 = (r) => ringArea(r) * M_PER_PT * M_PER_PT;
  return { grossM2: m2(OUTER), openingAM2: m2(OPENING_A), openingBM2: m2(OPENING_B), netAfterAM2: m2(OUTER) - m2(OPENING_A), netM2: m2(OUTER) - m2(OPENING_A) - m2(OPENING_B), perimeterM: 2 * (400 + 300) * M_PER_PT };
}
// What is bought for the three T-08 items, computed here from the fixture and the pack rules, never read from the app.
export const MARKERS = [[250, 200], [350, 200], [450, 200]];
export function purchase(order, pack) { const packs = Math.ceil(order / pack - 1e-9); return { packs, purchased: packs * pack, surplus: packs * pack - order }; }
export function expectedPurchases() {
  const e = expected();
  return {
    floor: { net: e.grossM2, pack: 10, waste: 0, order: e.grossM2, ...purchase(e.grossM2, 10) },
    skirting: { net: e.perimeterM, pack: 6, waste: 10, order: e.perimeterM * 1.1, ...purchase(e.perimeterM * 1.1, 6) },
    skirtingRepacked: { net: e.perimeterM, pack: 5, waste: 10, order: e.perimeterM * 1.1, ...purchase(e.perimeterM * 1.1, 5) },
    brackets: { net: 3, pack: 2, waste: 0, order: 3, ...purchase(3, 2) },
  };
}
