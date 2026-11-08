// Geometry of the synthetic T-03 sheet set, in PDF points. Shared by the generator and the harness so expected totals are computed here, never read back from the app.
export const PAGE = { w: 1191, h: 842 };
/** metres per point on each sheet, from its scale bar: bar of BAR_PT points is BAR_M metres. */
export const BAR_PT = 400;
export const BAR_Y = 110;
export const SHEETS = [
  { name: "Ground floor", barM: 10, rectangle: [[200, 200], [600, 450]], posts: [[200, 200], [600, 200], [600, 450]], run: null },
  { name: "First floor", barM: 10, rectangle: [[250, 180], [550, 380]], posts: [[250, 180], [550, 380]], run: null },
  { name: "Site plan", barM: 20, rectangle: null, posts: [[150, 200], [550, 200], [550, 400], [900, 400]], run: [[150, 200], [550, 200], [550, 400], [900, 400]] },
];

/** Independent expectations in metres, square metres and each. The run is traced along the rectangle on the sheets that have one. */
export function expected() {
  const rows = SHEETS.map((sheet) => {
    const mPerPt = sheet.barM / BAR_PT, d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const rect = sheet.rectangle ? (() => { const [[x0, y0], [x1, y1]] = sheet.rectangle; return { perimeterM: 2 * ((x1 - x0) + (y1 - y0)) * mPerPt, areaM2: (x1 - x0) * (y1 - y0) * mPerPt * mPerPt }; })() : null;
    const runM = sheet.run ? sheet.run.slice(1).reduce((sum, p, k) => sum + d(sheet.run[k], p), 0) * mPerPt : null;
    return { name: sheet.name, mPerPt, runM: sheet.run ? runM : (rect?.perimeterM ?? 0), perimeterM: rect?.perimeterM ?? 0, areaM2: rect?.areaM2 ?? 0, count: sheet.posts.length };
  });
  return { rows, lengthM: rows.reduce((a, r) => a + r.runM, 0), perimeterM: rows.reduce((a, r) => a + r.perimeterM, 0), areaM2: rows.reduce((a, r) => a + r.areaM2, 0), count: rows.reduce((a, r) => a + r.count, 0) };
}
