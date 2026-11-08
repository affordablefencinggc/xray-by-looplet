// C-13 proof-only extras (2026-11-08, the chief's GO after the C-13 analysis). A NEW journey, not an edit of an old one. Headless Chromium at desktop 1280x800 and tablet 834x1112;
// buttons and text boxes are driven with real pointer and keyboard events (a drop-down is set with Playwright's selectOption, which makes the browser fire its own change event).
//
//   A  The October plot-styles journey's idea at 1:50, 1:100 and 1:200 with a SECTION and an EAST elevation viewport beside the plan: "Add viewport" twice on Drawing sheets, "Sheet default scale" set
//      to each scale, and the REAL "Export sheet as PDF" button pressed. First with no plot style declared (what the band of 0.18 to 0.9 pt does to a default weight), then with the table typed
//      into the Plot styles panel (cut outlines 0.5 mm, hatching 0.09 mm, dimensions 0.18 mm). Each downloaded PDF is read back with the October reader (pdf-marks.mjs, unchanged) and compared with the
//      marks the app's own code draws (read in the page from the app's own sheets.ts); the paper preview's strokes are read from the page as well, because the preview and the PDF do not share the band.
//   B  The REAL "Export DXF" download of the same design with the table declared: its entities and layers read as plain DXF groups, the table found only inside the embedded-model comment, and the
//      app's own "What each export keeps and does not carry" opened and read.
//   C  For the crop step (probe/render-crops.mjs): where, on the PDF page, a 40 x 25 mm window of PAPER around a wall corner of each viewport is, at each scale.
//
// These checks PIN what the code does today (the band, the DXF); they are not a statement that it is right. If the owner changes the default weights or has the DXF carry the table they are meant to be revised.
//
//   node c13-plot-scales.mjs [http://127.0.0.1:8127/]                   green run: every check must hold
//   node c13-plot-scales.mjs [http://127.0.0.1:8127/] --expect-red=band|weights|dxf
//        red run: the page is served one deliberately broken module (a Playwright route rewrites it on the way to the browser; nothing in the working tree is touched) and the named check must fail
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { hexOf, marksOfPdf } from "../../2026-10-27-c13-plot-styles/browser/pdf-marks.mjs";

const redArg = process.argv.find((a) => a.startsWith("--expect-red")) ?? "";
const red = redArg ? (redArg.split("=")[1] || "band") : "";
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid: one viewport; the committed evidence is always a full run
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? `c13-plot-scales.red-${red}.json` : "c13-plot-scales.json");
const MM = 72 / 25.4, MIN_PT = 0.18, MAX_PT = 0.9, SCALES = [50, 100, 200];
const WINDOW_MM = { width: 40, height: 25 }; // the window of PAPER the crop step draws, centred on a wall corner
const SOURCE_PATHS = ["src/studio/architect/sheets.ts", "src/studio/architect/plotStyles.ts", "src/studio/architect/exchange.ts", "src/studio/architect/dxfLayers.ts", "src/studio/architect/conversionReport.ts", "src/studio/architect/drawing.ts", "src/studio/architect/DrawingPrimitives.tsx", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/ArchitectCadExchange.tsx"];
const NAMES = { wall: "Cut outlines", hatch: "Hatching", dimension: "Dimensions" };
const DECLARE = [{ role: "wall", colour: "#112233", weight: "0.5" }, { role: "hatch", colour: "#445566", weight: "0.09" }, { role: "dimension", colour: "#aa1100", weight: "0.18" }];
const DECLARED_PT = { wall: 0.5 * MM, hatch: 0.09 * MM, dimension: 0.18 * MM };
const round2 = (n) => Math.round(n * 100) / 100, round3 = (n) => Math.round(n * 1000) / 1000;
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);

// A red run serves the page ONE module with ONE deliberate break. Nothing on disk changes; the Vite dev server still serves the real file.
const BREAKS = {
  // The dev server prints numbers without their leading zero (Math.max(.18, Math.min(.9, ...)), so the patterns allow both spellings.
  band: { file: "src/studio/architect/sheets.ts", what: "the PDF writer's legible band for a default weight (0.18 to 0.9 pt) is widened to 0.01 to 9 pt, so a default weight is no longer moved", find: /Math\.max\(0?\.18, Math\.min\(0?\.9,/, put: "Math.max(.01, Math.min(9,", expect: /in the downloaded PDF at the width the band gives it/ },
  weights: { file: "src/studio/architect/sheets.ts", what: "the PDF writer ignores a declared paper weight and draws the default weight instead", find: /item\.weightMm !== (?:undefined|void 0) \?/, put: "false ?", expect: /at its declared paper weight and ink/ },
  dxf: { file: "src/studio/architect/dxfLayers.ts", what: "the DXF layer table is written with colour 1 instead of colour 7", find: /colour: 7/g, put: "colour: 1", expect: /every layer of the DXF is colour 7/ },
};
if (red && !BREAKS[red]) throw new Error("unknown break " + red + "; choose " + Object.keys(BREAKS).join(", "));

async function bootWith(browser, vp, errors, evidence) {
  // The same steps as walk-lib's boot, with the one extra a red run needs: the route is installed before the page loads anything.
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  if (red) {
    const b = BREAKS[red];
    evidence.break ??= { name: red, file: b.file, what: b.what, find: String(b.find), put: b.put, requests: {}, appliedBy: {} };
    evidence.break.requests[vp.name] = 0; evidence.break.appliedBy[vp.name] = 0;
    await context.route(`**/${b.file}*`, async (route) => {
      const response = await route.fetch(), before = await response.text(), body = before.replace(b.find, b.put);
      evidence.break.requests[vp.name]++;
      if (body !== before) evidence.break.appliedBy[vp.name]++;
      const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
      await route.fulfill({ response, body, headers });
    });
  }
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) errors.push("console: " + m.text()); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.waitForTimeout(2200);
  return { context, page };
}

// ---- helpers copied from proof/growth/2026-10-27-c13-plot-styles/browser/plot-styles.mjs (the same real-input steps) ----
async function goToSheets(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
}
const panel = (page) => page.locator('[data-testid="plot-styles"]');
async function openPanel(page) { const d = panel(page); await d.waitFor(); if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click(); await page.waitForTimeout(300); }
async function typeInto(page, label, text) {
  const input = page.getByLabel(label, { exact: true });
  await input.scrollIntoViewIfNeeded(); await input.click();
  await page.keyboard.press("Control+A"); await page.keyboard.press("Delete");
  if (text) await page.keyboard.type(text, { delay: 20 });
  await page.keyboard.press("Enter"); await page.waitForTimeout(600);
}
const stored = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
const clearance = (locator) => locator.evaluate((el) => {
  let top = 0, bottom = innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p === document.body || p === document.documentElement) continue;
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) { const r = p.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
  }
  const bars = [...document.querySelectorAll("body *")].filter((e) => { const p = getComputedStyle(e).position; return p === "sticky" || p === "fixed"; }).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 200 && r.height > 8);
  top = Math.max(top, ...bars.filter((b) => b.top <= 4).map((b) => b.bottom));
  bottom = Math.min(bottom, ...bars.filter((b) => b.top > innerHeight * 0.5).map((b) => b.top));
  const r = el.getBoundingClientRect();
  const seen = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 6, r.top + 6], [r.right - 6, r.bottom - 6]].map(([x, y]) => { const hit = document.elementFromPoint(x, y); return Boolean(hit) && (hit === el || el.contains(hit)); });
  return { top: r.top, bottom: r.bottom, visibleTop: top, visibleBottom: bottom, seen };
});
async function scrollClear(page, locator, edge = "top") {
  const vp = page.viewportSize();
  for (let i = 0; i < 10; i++) {
    const c = await clearance(locator);
    const dy = edge === "top" ? c.top - (c.visibleTop + 8) : c.bottom - (c.visibleBottom - 8);
    if (Math.abs(dy) <= 6) return;
    await page.mouse.move(vp.width * 0.4, vp.height * 0.55);
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(350);
  }
}
async function exportPdf(page) {
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByRole("button", { name: "Export sheet as PDF" }).first().click()]);
  return readFileSync(await download.path());
}
const saveFile = (vp, name, bytes) => { const dir = join(packageDir, red ? join("runs-red", red) : "runs", vp.name); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), bytes); };

// ---- new helpers ----
async function addViewport(page, view) {
  await page.getByLabel("New viewport projection", { exact: true }).selectOption(view); await page.waitForTimeout(200);
  await page.getByRole("button", { name: "Add viewport", exact: true }).click(); await page.waitForTimeout(900);
}
async function setScale(page, scale) { await page.getByLabel("Sheet default scale", { exact: true }).selectOption(String(scale)); await page.waitForTimeout(1200); }
const pdfNotice = async (page) => { const n = page.locator('p[role="status"]').filter({ hasText: /^Exported .*\.pdf\./ }).first(); await n.waitFor({ timeout: 15000 }); return clean(await n.innerText()); };

/**
 * What the app's OWN code draws for each viewport of the saved sheet, read in the page: every stroked mark with its role, width in drawing units (model millimetres) and declared paper weight,
 * where the viewport puts the model on the PDF page, and the wall corner nearest the middle of the viewport that a 40 x 25 mm window of paper can be centred on without leaving the viewport at 1:50.
 */
const appMarks = (page, win) => page.evaluate(async (win) => {
  const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x));
  const { viewportBox, sheetViewports, paperSize } = await import("/src/studio/architect/sheets.ts");
  const { validateProject } = await import("/src/studio/architect/model.ts");
  const p = validateProject(JSON.parse(localStorage.getItem(key))), mm = 72 / 25.4, [, h] = paperSize(p);
  return sheetViewports(p).map((v) => {
    const { items, box } = viewportBox(p, v), scale = Number(v.scale), s = mm / scale, ox = v.x * mm - box[0] * s, oy = (h - v.y) * mm + box[1] * s;
    const centre = [box[0] + box[2] / 2, box[1] + box[3] / 2];
    // Where a model point lands on the paper at 1:50 (the strictest scale): the window must stay inside the viewport's clip rectangle (the PDF clips to width x (height - 8)).
    const at50 = ([X, Y]) => [v.x + v.width / 2 + (X - centre[0]) / 50, v.y + (v.height - 8) / 2 + (Y - centre[1]) / 50];
    const fits = (pt) => { const [px, py] = at50(pt); return px - win.width / 2 >= v.x + 1 && px + win.width / 2 <= v.x + v.width - 1 && py - win.height / 2 >= v.y + 1 && py + win.height / 2 <= v.y + v.height - 8 - 1; };
    const verts = items.filter((i) => i.role === "wall").flatMap((i) => (i.rings ? i.rings.flat() : i.points ?? []));
    const near = verts.filter(fits).sort((a, b) => Math.hypot(a[0] - centre[0], a[1] - centre[1]) - Math.hypot(b[0] - centre[0], b[1] - centre[1]))[0];
    const anchor = near ?? centre, ax = ox + anchor[0] * s, ay = oy - anchor[1] * s;
    return {
      view: v.view, scale, id: v.id,
      rectMm: { x: v.x, y: v.y, width: v.width, height: v.height },
      anchorModelMm: anchor, anchorIsWallCorner: Boolean(near),
      windowPt: { left: ax - (win.width / 2) * mm, right: ax + (win.width / 2) * mm, bottom: ay - (win.height / 2) * mm, top: ay + (win.height / 2) * mm },
      windowInsideViewport: (ax - (win.width / 2) * mm >= v.x * mm) && (ax + (win.width / 2) * mm <= (v.x + v.width) * mm) && (ay + (win.height / 2) * mm <= (h - v.y) * mm) && (ay - (win.height / 2) * mm >= (h - v.y - v.height + 8) * mm),
      strokes: items.filter((i) => i.kind !== "text" && i.stroke && i.stroke !== "none").map((i) => ({ role: i.role ?? null, stroke: i.stroke, width: i.width ?? 10, weightMm: i.weightMm ?? null })),
    };
  });
}, win);
const predictedWidth = (mark, scale) => (mark.weightMm !== null ? mark.weightMm * MM : Math.max(MIN_PT, Math.min(MAX_PT, mark.width * (MM / scale))));
const trueWidth = (mark, scale) => mark.width * (MM / scale);
/** Greedy match of two sorted lists within a tolerance: the widths in `wanted` that the PDF's strokes in `have` do not account for (the PDF also holds strokes the marks do not: frame, title rule, scale bar, north arrow). */
function uncovered(have, wanted, tol = 0.006) {
  const h = [...have].sort((a, b) => a - b), w = [...wanted].sort((a, b) => a - b), missing = [];
  let i = 0;
  for (const x of w) { while (i < h.length && h[i] < x - tol) i++; if (i < h.length && Math.abs(h[i] - x) <= tol) i++; else missing.push(round2(x)); }
  return missing;
}
/** The strokes the paper preview paints, from the browser's computed style: width in drawing units (model millimetres) and ink. */
const previewStrokes = (page) => page.evaluate(() => {
  const hex = (s) => { const m = s.match(/rgba?\((\d+), (\d+), (\d+)/); return m ? "#" + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("") : s; };
  const out = [];
  for (const el of document.querySelectorAll("svg.arch-paper g[data-viewport] > svg > *")) {
    if (el.tagName.toLowerCase() === "text") continue;
    const cs = getComputedStyle(el);
    if (cs.stroke === "none") continue;
    out.push({ width: parseFloat(cs.strokeWidth), stroke: hex(cs.stroke) });
  }
  return out;
});

/** A DXF as groups: the HEADER's version, the LAYER and LTYPE table records, the entities of ENTITIES (each with its group codes), and the 999 comments. */
function readDxf(text) {
  const rows = text.split(/\r?\n/), pairs = [];
  for (let i = 0; i + 1 < rows.length; i += 2) pairs.push([rows[i].trim(), rows[i + 1]]);
  const tables = {}, entities = [], comments = [];
  let section = null, table = null, current = null;
  for (let i = 0; i < pairs.length; i++) {
    const [code, value] = pairs[i];
    if (code === "999") { comments.push(value); continue; }
    if (code === "0" && value === "SECTION") { section = pairs[i + 1]?.[1]; current = null; continue; }
    if (code === "0" && value === "ENDSEC") { section = null; current = null; continue; }
    if (section === "TABLES") {
      if (code === "0" && value === "TABLE") { table = pairs[i + 1]?.[1]; current = null; continue; }
      if (code === "0" && value === "ENDTAB") { table = null; current = null; continue; }
      if (table && code === "0") { current = { codes: {} }; (tables[table] ??= []).push(current); continue; }
      if (table && current) (current.codes[code] ??= []).push(value);
    } else if (section === "ENTITIES") {
      if (code === "0") { current = { type: value, codes: {} }; entities.push(current); continue; }
      if (current) (current.codes[code] ??= []).push(value);
    }
  }
  return { acadver: (text.match(/\$ACADVER\r?\n\s*1\r?\n(\w+)/) ?? [])[1] ?? null, layers: tables.LAYER ?? [], linetypes: tables.LTYPE ?? [], entities, comments };
}

async function journey(browser, vp, evidence, shot) {
  const errors = [], checks = [], facts = { scales: {}, crops: {} };
  const { context, page } = await bootWith(browser, vp, errors, evidence);
  const ok = (name, condition, detail = "") => { checks.push({ name, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, name + (detail ? ": " + clean(detail) : "")); };
  const capturePaper = async (file, caption) => {
    const svg = page.locator("svg.arch-paper").first();
    await scrollClear(page, svg, "top");
    const c = await clearance(svg);
    ok(`the top of the paper preview is clear of the header for the capture ${file}`, c.top >= c.visibleTop - 1 && c.seen[0], JSON.stringify(c));
    await shot(page, vp.name, file, caption);
  };
  try {
    // A1. The demonstration design on Drawing sheets, then a section and an east viewport beside the plan.
    await goToSheets(page);
    ok("no plot styles are stored for a fresh design", (await stored(page)).plotStyles === undefined);
    await addViewport(page, "section"); await addViewport(page, "east");
    const views = (await stored(page)).sheet.viewports.map((v) => v.view);
    ok("the sheet holds a plan, a section and an east viewport", JSON.stringify(views) === JSON.stringify(["plan", "section", "east"]), JSON.stringify(views));

    // A2. No table declared: the three scales, each exported with the real button and read back.
    for (const scale of SCALES) {
      await setScale(page, scale);
      const marks = await appMarks(page, WINDOW_MM), strokes = marks.flatMap((m) => m.strokes.map((s) => ({ ...s, view: m.view })));
      ok(`1:${scale}: all three viewports are at 1:${scale}`, marks.length === 3 && marks.every((m) => m.scale === scale), JSON.stringify(marks.map((m) => `${m.view}@1:${m.scale}`)));
      const bytes = await exportPdf(page); saveFile(vp, `export-default-1to${scale}.pdf`, bytes);
      const notice = await pdfNotice(page);
      const real = marksOfPdf(bytes).inks.filter((i) => i.paint !== "fill" && i.width > 0.0001).map((i) => i.width);
      const missing = uncovered(real, strokes.map((s) => predictedWidth(s, scale)));
      ok(`1:${scale}: every stroke the three viewports are drawn from is in the downloaded PDF at the width the band gives it`, missing.length === 0, missing.length ? `${missing.length} missing, e.g. ${missing.slice(0, 8).join(", ")} pt` : `${strokes.length} strokes, ${real.length} read back`);
      // The paper preview on screen: does it apply the band?
      const preview = await previewStrokes(page);
      const previewWidths = preview.map((q) => round3(q.width)).sort((a, b) => a - b), trueWidths = strokes.map((s) => round3(s.width)).sort((a, b) => a - b);
      ok(`1:${scale}: the paper preview paints every stroke at its true-to-scale width (it does not apply the band)`, previewWidths.length === trueWidths.length && previewWidths.every((w, i) => w === trueWidths[i]), `${previewWidths.length} strokes on screen, ${trueWidths.length} marks`);
      const moved = strokes.filter((s) => { const t = trueWidth(s, scale); return t < MIN_PT - 1e-9 || t > MAX_PT + 1e-9; }).length, share = moved / strokes.length;
      const finals = (role) => [...new Set(strokes.filter((s) => s.role === role).map((s) => round2(predictedWidth(s, scale))))].sort((a, b) => a - b);
      const hatch = finals("hatch"), wall = finals("wall"), distinct = !wall.some((w) => hatch.includes(w));
      const byView = Object.fromEntries(["plan", "section", "east"].map((view) => { const own = strokes.filter((s) => s.view === view), m = own.filter((s) => { const t = trueWidth(s, scale); return t < MIN_PT - 1e-9 || t > MAX_PT + 1e-9; }).length; return [view, { strokes: own.length, moved: m }]; }));
      facts.scales[`default-1to${scale}`] = { strokes: strokes.length, moved, sharePercent: Math.round(share * 100), byView, hatchPt: hatch, cutOutlinePt: wall, hatchDistinctFromEveryOutline: distinct, pdfStrokesRead: real.length, previewStrokesOnScreen: preview.length, previewHatchPaperMm: round3(Math.min(...strokes.filter((s) => s.role === "hatch").map((s) => s.width)) / scale), pdfHatchMm: round3(Math.min(...hatch) / MM), pdfNotice: notice, pdfNoticeMentionsWeight: /weight|thin|hairline|minimum|band/i.test(notice) };
      if (scale === 50) ok("1:50: the band moves few of the strokes (under 10 %) and hatching keeps a weight no cut outline has", share < 0.10 && distinct, `${moved} of ${strokes.length} (${Math.round(share * 100)} %), hatch ${JSON.stringify(hatch)} outlines ${JSON.stringify(wall)}`);
      else ok(`1:${scale}: the band moves most of the strokes (over ${scale === 100 ? 80 : 90} %) and hatching shares a weight with a cut outline`, share > (scale === 100 ? 0.80 : 0.90) && !distinct, `${moved} of ${strokes.length} (${Math.round(share * 100)} %), hatch ${JSON.stringify(hatch)} outlines ${JSON.stringify(wall)}`);
      facts.crops[scale] = marks.map((m) => ({ view: m.view, anchorModelMm: m.anchorModelMm, anchorIsWallCorner: m.anchorIsWallCorner, windowPt: m.windowPt, windowInsideViewport: m.windowInsideViewport, rectMm: m.rectMm }));
      ok(`1:${scale}: a ${WINDOW_MM.width} x ${WINDOW_MM.height} mm window of paper lies inside each viewport's clip rectangle, centred on a wall corner in the plan`, marks.every((m) => m.windowInsideViewport) && marks.find((m) => m.view === "plan").anchorIsWallCorner, JSON.stringify(marks.map((m) => `${m.view}: wall corner ${m.anchorIsWallCorner}, inside ${m.windowInsideViewport}`)));
      if (scale === 50 || scale === 200) await capturePaper(`0${scale === 50 ? 1 : 2}-sheet-1to${scale}-default.png`, `the paper preview with a plan, a section and an east viewport at 1:${scale}, no plot style declared`);
    }
    saveFile(vp, "crop-geometry.json", Buffer.from(JSON.stringify({ windowMm: WINDOW_MM, note: "windowPt is in PDF points with y counted from the BOTTOM of the page; one entry per viewport (plan, section, east) at each scale", crops: facts.crops }, null, 2) + "\n"));

    // A3. The table typed into Plot styles, then the same three scales: a declared weight is exact and the hierarchy survives.
    await openPanel(page);
    for (const d of DECLARE) { await typeInto(page, `${NAMES[d.role]} colour`, d.colour); await typeInto(page, `${NAMES[d.role]} line weight in millimetres`, d.weight); }
    const want = { wall: { colour: "#112233", weightMm: 0.5 }, hatch: { colour: "#445566", weightMm: 0.09 }, dimension: { colour: "#aa1100", weightMm: 0.18 } };
    ok("the three declared styles are saved in the design", JSON.stringify(canon((await stored(page)).plotStyles)) === JSON.stringify(canon(want)), JSON.stringify((await stored(page)).plotStyles));
    for (const scale of [200, 100, 50]) {
      await setScale(page, scale);
      const marks = await appMarks(page, WINDOW_MM), strokes = marks.flatMap((m) => m.strokes);
      const bytes = await exportPdf(page); saveFile(vp, `export-declared-1to${scale}.pdf`, bytes);
      const inks = marksOfPdf(bytes).inks.filter((i) => i.paint !== "fill"), preview = await previewStrokes(page), roles = {};
      for (const role of ["wall", "hatch", "dimension"]) {
        const wanted = strokes.filter((s) => s.role === role).length, colour = want[role].colour;
        const have = inks.filter((i) => hexOf(i.stroke) === colour && Math.abs(i.width - DECLARED_PT[role]) < 0.01).length;
        const onScreen = preview.filter((q) => q.stroke === colour && Math.abs(q.width - want[role].weightMm * scale) < 0.001).length;
        roles[role] = { wanted, inPdfAtDeclaredWidth: have, inPreviewAtDeclaredWidth: onScreen, declaredPt: round2(DECLARED_PT[role]) };
      }
      facts.scales[`declared-1to${scale}`] = roles;
      ok(`1:${scale} declared: every cut outline, hatch line and dimension stroke of the three viewports is in the PDF at its declared paper weight and ink`, Object.values(roles).every((r) => r.wanted > 0 && r.inPdfAtDeclaredWidth >= r.wanted), JSON.stringify(roles));
      ok(`1:${scale} declared: the paper preview paints the same strokes at the declared weight and ink`, Object.values(roles).every((r) => r.inPreviewAtDeclaredWidth >= r.wanted), JSON.stringify(roles));
      ok(`1:${scale} declared: hatching (0.09 mm), dimensions (0.18 mm) and cut outlines (0.5 mm) keep three different weights`, new Set(Object.values(roles).map((r) => r.declaredPt)).size === 3, JSON.stringify(Object.values(roles).map((r) => r.declaredPt)));
      if (scale === 200) await capturePaper("03-sheet-1to200-declared.png", "the paper preview at 1:200 with cut outlines 0.5 mm, hatching 0.09 mm and dimensions 0.18 mm declared");
    }

    // B. The real Export DXF download, with the table declared: what its entities and layers carry, and what the app says about it.
    const exchange = page.locator("footer.arch-exchange");
    await scrollClear(page, exchange.getByRole("button", { name: "Export DXF", exact: true }), "bottom");
    const [dxfDownload] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), exchange.getByRole("button", { name: "Export DXF", exact: true }).click()]);
    const dxfBytes = readFileSync(await dxfDownload.path()); saveFile(vp, "architect-design-declared.dxf", dxfBytes);
    const dxfText = dxfBytes.toString("utf8"), { acadver, layers, linetypes, entities, comments } = readDxf(dxfText);
    const byType = entities.reduce((h, e) => ({ ...h, [e.type]: (h[e.type] ?? 0) + 1 }), {});
    const carrying = (code) => entities.filter((e) => e.codes[code]).length;
    const noticeBox = exchange.locator("p.arch-note").first(); await noticeBox.waitFor({ timeout: 15000 });
    const dxfNotice = clean(await noticeBox.innerText());
    facts.dxf = { file: dxfDownload.suggestedFilename(), bytes: dxfBytes.length, acadver, entities: entities.length, byType, entitiesCarryingColour62: carrying("62"), trueColour420: carrying("420"), lineweight370: carrying("370"), thickness39: carrying("39"), linetype6: carrying("6"), layers: layers.map((l) => ({ name: l.codes["2"]?.[0], colour: l.codes["62"]?.[0], linetype: l.codes["6"]?.[0], lineweight: l.codes["370"]?.[0] ?? null })), linetypeTable: linetypes.map((l) => l.codes["2"]?.[0]), modelCommentLines: comments.filter((c) => c.startsWith("XRAY_MODEL:")).length, notice: dxfNotice };
    ok("the file the Export DXF button downloads is architect-design.dxf, an ASCII DXF of version AC1027 with a drawing in it", facts.dxf.file === "architect-design.dxf" && acadver === "AC1027" && entities.length > 100, JSON.stringify({ file: facts.dxf.file, acadver, entities: entities.length }));
    ok("no entity of the DXF carries a colour, a true colour, a lineweight, a thickness or a linetype of its own", ["62", "420", "370", "39", "6"].every((c) => carrying(c) === 0), JSON.stringify({ byType, c62: carrying("62"), c420: carrying("420"), c370: carrying("370"), c39: carrying("39"), c6: carrying("6") }));
    ok("every layer of the DXF is colour 7, CONTINUOUS and has no lineweight", layers.length >= 1 && layers.every((l) => l.codes["62"]?.[0] === "7" && /^continuous$/i.test(l.codes["6"]?.[0] ?? "") && !l.codes["370"]), JSON.stringify(facts.dxf.layers));
    ok("the DXF holds no dimension, hatch or solid entity and declares no line type but CONTINUOUS", !byType.DIMENSION && !byType.HATCH && !byType.SOLID && facts.dxf.linetypeTable.every((n) => /^(continuous|byblock|bylayer)$/i.test(n)), JSON.stringify({ byType, linetypes: facts.dxf.linetypeTable }));
    const encoded = comments.filter((c) => /^XRAY_MODEL:\d+:\d+:/.test(c)).sort((a, b) => Number(a.split(":")[1]) - Number(b.split(":")[1])).map((c) => c.split(":").slice(3).join(":")).join("");
    const embedded = JSON.parse(decodeURIComponent(escape(atob(encoded))));
    ok("the declared table is in the file only inside the embedded-model comment lines (group 999), equal to the saved design's", comments.some((c) => c.startsWith("XRAY_MODEL:")) && JSON.stringify(canon(embedded.project.plotStyles)) === JSON.stringify(canon((await stored(page)).plotStyles)) && !/#112233|#445566|#aa1100/i.test(dxfText.replace(/^999\r?\nXRAY_MODEL:.*$/gm, "")), JSON.stringify(embedded.project.plotStyles));
    ok("the notice the page shows after the DXF download names the pen colours and line weights it does not carry", /^Exported architect-design\.dxf\. DXF export does not carry: .*the declared pen colours and line weights/.test(dxfNotice), dxfNotice);
    await scrollClear(page, exchange, "top");
    ok("the CAD exchange row and its notice are clear of the header for the capture", await (async () => { const c = await clearance(noticeBox); return c.top >= c.visibleTop - 1 && c.bottom <= c.visibleBottom + 1 && c.seen[0]; })());
    await shot(page, vp.name, "04-dxf-notice.png", "the CAD exchange row and the notice shown after Export DXF with the plot styles declared");
    // The footer holds several "keeps and does not carry" disclosures (GeoJSON, LandXML, ...): the one that lists the DXF is marked data-conversion-report="dxf dwg ...".
    const report = exchange.locator('details[data-conversion-report~="dxf"]');
    ok("the footer's own disclosure for the CAD exports is titled What each export keeps and does not carry", (await report.locator("summary").first().innerText()).trim() === "What each export keeps and does not carry");
    await report.locator("summary").first().click(); await page.waitForTimeout(700);
    const dxfSection = report.locator('section[data-format="dxf"]'), plotLine = dxfSection.locator('li[data-entry="plot-styles"]');
    const lines = { plotStyles: clean(await plotLine.innerText()), fills: clean(await dxfSection.locator('li[data-entry="fills"]').innerText()), dimensions: clean(await dxfSection.locator('li[data-entry="dimensions"]').innerText()), linetypes: clean(await dxfSection.locator('li[data-entry="linetypes"]').innerText()) };
    facts.dxf.reportLines = lines;
    ok("the app's own export report, opened on screen, says plot styles are not written and fills are outlines on colour 7", /plot styles are not written/.test(lines.plotStyles) && /outlines only, on colour 7/.test(lines.fills) && /not dimension entities/.test(lines.dimensions) && /only the CONTINUOUS line type/.test(lines.linetypes), JSON.stringify(lines));
    await scrollClear(page, plotLine, "bottom");
    ok("the plot-styles line of the DXF report is clear of the bars for the capture", await (async () => { const c = await clearance(plotLine); return c.top >= c.visibleTop - 1 && c.bottom <= c.visibleBottom + 1 && c.seen[0]; })());
    await shot(page, vp.name, "05-dxf-report-plot-styles.png", "What each export keeps and does not carry, opened: the DXF does not write plot styles");
    const dwg = exchange.getByRole("button", { name: "Export DWG" }).first();
    facts.dwg = { buttonPresent: (await dwg.count()) > 0, enabled: (await dwg.count()) > 0 ? await dwg.isEnabled() : null, title: (await dwg.count()) > 0 ? await dwg.getAttribute("title") : null };

    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, facts, browserErrors: errors });
    console.log(`[${vp.name}] ${checks.length} checks passed`);
    for (const [k, v] of Object.entries(facts.scales)) console.log("  " + k + " " + JSON.stringify(v).slice(0, 420));
    console.log("  dxf " + JSON.stringify({ ...facts.dxf, layers: undefined, reportLines: undefined, notice: undefined }));
  } catch (error) {
    await shot(page, vp.name, "failure.png", "the page at the check that failed").catch(() => {});
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, facts, browserErrors: errors, failure: clean(error instanceof Error ? error.message : error) });
    throw error;
  } finally {
    await context.close();
  }
}

const evidence = makeEvidence({ schema: "xray.c13.plot-scales/v1", baseUrl, mode: red ? "red:" + red : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red: Boolean(red), redDir: red ? `runs-red/${red}` : "runs-red" }); // one folder per break, so a later break does not overwrite an earlier one's captures
let browser; const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of runViewports) {
    try { await journey(browser, vp, evidence, shot); }
    catch (error) { failures.push({ viewport: vp.name, message: clean(error instanceof Error ? error.message : error) }); console.error(`[${vp.name}] ` + failures.at(-1).message.slice(0, 600)); if (!red) break; }
  }
} finally {
  await browser?.close();
  const first = failures[0] ? new Error(failures[0].message) : null;
  finish(evidence, resultPath, first);
  if (red) {
    // A red run counts only if the broken module really reached the page in every viewport (otherwise a green run would pass for a red one).
    const expectation = BREAKS[red].expect, appliedEverywhere = runViewports.every((v) => (evidence.break?.appliedBy?.[v.name] ?? 0) > 0);
    const as = failures.length === runViewports.length && failures.every((f) => expectation.test(f.message)) && appliedEverywhere;
    evidence.expectedRed = { break: red, appliedEverywhere, failedAtExpectedCheck: as, failures };
    writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
    console.log(`C-13 PLOT SCALES AND DXF RED ${red}: ${as ? "FAILED AT THE EXPECTED CHECK IN EVERY VIEWPORT (break applied " + JSON.stringify(evidence.break.appliedBy) + ")" : "NOT AS EXPECTED (applied " + JSON.stringify(evidence.break?.appliedBy) + ", failures " + failures.length + ")"}`);
    process.exitCode = as ? 0 : 1;
  } else {
    if (failures.length) process.exitCode = 1;
    console.log("C-13 PLOT SCALES AND DXF " + evidence.result);
  }
}
