// Topic 4, wave 0: the plan-to-3D coverage matrix. A parametric generator of SYNTHETIC plans (no customer drawing) and a runner that sends each one straight through the
// engine (python -m xray.plan_trace_protocol) and records what was read. The same house as the plan-styles walk: 8 wall segments and 3 openings, A3 landscape,
// a printed "SCALE 1:100 @ A3" note, so the engine's scale is read from the sheet, never guessed. 1 pt on the page is 35.28 mm of building at 1:100.
// Run from the repository root:  node proof/growth/2026-10-26-plan-coverage/matrix.mjs            (writes matrix.json and MATRIX.md next to this file)
//                                node proof/growth/2026-10-26-plan-coverage/matrix.mjs --only "fill grey"   (runs the cases whose name contains the text, prints, writes nothing)
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const W = 1191, H = 842, MM_PER_PT = 35.28;           // page points; building millimetres per page point at 1:100
const X0 = 200, Y0 = 150, WW = 640, HH = 440;          // house outline on the page, in points (top-left origin)
const TRUTH = { walls: 8, openings: 3 };               // what is drawn: 8 wall segments, 3 gaps (two windows or doors in the outer walls, one in the inner wall)
const fy = (y) => H - y;
const f = (n) => String(Math.round(n * 100) / 100);

/** The 8 wall segments for a wall of thickness t (points), as [x, y, w, h] with the top-left outer corner fixed, so a thicker wall grows inward. */
function wallRects(t, shortReturn = false, cornerDoor = false, topGapPt = null) {
  return [
    // shortReturn: the top wall's left piece is a 10 pt (353 mm) return, under the wall reader's 500 mm minimum, and the 80 pt gap sits between it and the rest of the wall.
    // cornerDoor: the top wall has no left piece at all: it starts 26 pt (917 mm) from the face of the left wall, so the door there has wall on one side only along its own line.
    // topGapPt: the top wall's gap is this wide (points) instead of 80, so a window-sized gap (42.5 pt is 1500 mm) can be drawn.
    ...(cornerDoor ? [[X0 + t + 26, Y0, WW - t - 26, t]] : shortReturn ? [[X0, Y0, 10, t], [X0 + 90, Y0, WW - 90, t]] : topGapPt ? [[X0, Y0, 80, t], [X0 + 80 + topGapPt, Y0, WW - 80 - topGapPt, t]] : [[X0, Y0, 80, t], [X0 + 160, Y0, WW - 160, t]]),
    [X0, Y0 + HH - t, 300, t], [X0 + 380, Y0 + HH - t, WW - 380, t],
    [X0, Y0, t, HH], [X0 + WW - t, Y0, t, HH],
    [X0 + 360, Y0 + t, t, 150], [X0 + 360, Y0 + 250, t, HH - 250 - t],
  ];
}

/** Drawing operators for one wall style. style: fill | double | outline | hatch | stroke. t is the wall thickness in points; stroke width (points) only for "stroke". */
/** A quarter-circle door swing drawn as a run of short stroked segments (the way many CAD exports write it): centre (hx, hy) in top-left page points, angles in degrees. */
function swing(hx, hy, r, from, to, segments = 12) {
  const points = [];
  for (let i = 0; i <= segments; i++) { const a = ((from + ((to - from) * i) / segments) * Math.PI) / 180; points.push(`${f(hx + r * Math.cos(a))} ${f(fy(hy + r * Math.sin(a)))}`); }
  return `${points[0]} m ${points.slice(1).map((point) => point + " l").join(" ")} S`;
}
/** The house's three openings, each with a door swing when its flag is set: the 80 pt gaps in the top and bottom walls and the gap in the inner wall. */
function doorSwings(doors, t) {
  const innerHinge = [X0 + 360 + t / 2, Y0 + t + 150], innerGap = Y0 + 250 - innerHinge[1];
  const all = [swing(X0 + 80, Y0 + t / 2, 80, 0, 90), swing(X0 + 300, Y0 + HH - t / 2, 80, 0, -90), swing(innerHinge[0], innerHinge[1], innerGap, 90, 0)];
  return all.filter((_, i) => doors[i]).join("\n");
}

/**
 * The window and door tags a sheet prints beside the house's three openings (the 80 pt gaps in the top and bottom walls, the gap in the inner wall), as text lines in the top-left
 * point system: one entry per opening, null for none. "2800 @ 2040" is written as two lines, the way the owner's plan writes its doors. `stray` is a tag far from every opening.
 */
function tagText(tags, stray, t, text) {
  const spots = [[X0 + 85, Y0 + t + 30], [X0 + 305, Y0 + HH - t - 30], [X0 + 360 + t + 4, Y0 + 200]];
  const lines = [];
  (tags ?? []).forEach((tag, i) => {
    if (!tag) return;
    const [x, y] = spots[i];
    if (tag.includes(" @ ")) { const [width, rest] = tag.split(" @ "); lines.push(text(x, y, 9, width), text(x, y + 10, 9, `@ ${rest}`)); }
    else if (/^\d+ CSD$/.test(tag)) { const [width] = tag.split(" "); lines.push(text(x, y, 9, width), text(x, y + 10, 9, "CSD")); }     // a width with its type on the next line
    else lines.push(text(x, y, 9, tag));
  });
  if (stray) lines.push(text(X0 + 150, Y0 + 300, 9, stray));
  return lines.join("\n");
}

/**
 * Glazing drawn across a gap, the way a CAD export draws a window frame and its glass: `lines` separate strokes between the jambs, 1.7 pt (60 mm) apart across the wall's thickness,
 * each running `runOn` points past both jambs (0 is jamb to jamb; more is a wall face or facade line carrying on past the opening). On the top wall's gap, and on the bottom wall's
 * (80 pt, 2822 mm: far wider than a window) when `bottom` is set.
 */
function glazingLines(glazing, topGapPt, t) {
  if (!glazing?.lines) return "";
  const gaps = [];
  if (glazing.top !== false) gaps.push({ x0: X0 + 80, x1: X0 + 80 + (topGapPt ?? 80), y: Y0 });
  if (glazing.bottom) gaps.push({ x0: X0 + 300, x1: X0 + 380, y: Y0 + HH - t });
  const ops = [];
  for (const g of gaps) for (let k = 0; k < glazing.lines; k++) { const y = fy(g.y + 0.4 + k * 1.7), run = glazing.runOn ?? 0; ops.push(`${f(g.x0 - run)} ${f(y)} m ${f(g.x1 + run)} ${f(y)} l S`); }
  return ops.length ? `q 0 G 0.4 w\n${ops.join("\n")}\nQ` : "";
}

function drawing({ style, grey = 0, thicknessMm = 212, strokePt = 6, doors = null, shortReturn = false, cornerDoor = false, topGapPt = null, glazing = null }) {
  const t = thicknessMm / MM_PER_PT, ops = [];
  let head;
  for (const [x, y, w, h] of wallRects(t, shortReturn, cornerDoor, topGapPt)) {
    const horizontal = w > h;
    if (style === "fill") ops.push(`${f(x)} ${f(fy(y + h))} ${f(w)} ${f(h)} re f`);
    else if (style === "double") {
      if (horizontal) ops.push(`${f(x)} ${f(fy(y))} m ${f(x + w)} ${f(fy(y))} l S`, `${f(x)} ${f(fy(y + h))} m ${f(x + w)} ${f(fy(y + h))} l S`);
      else ops.push(`${f(x)} ${f(fy(y))} m ${f(x)} ${f(fy(y + h))} l S`, `${f(x + w)} ${f(fy(y))} m ${f(x + w)} ${f(fy(y + h))} l S`);
    } else if (style === "outline" || style === "hatch") {
      ops.push(`${f(x)} ${f(fy(y + h))} ${f(w)} ${f(h)} re S`);
      if (style === "hatch") {
        if (horizontal) for (let hx = x; hx < x + w - t; hx += 4) ops.push(`${f(hx)} ${f(fy(y + h))} m ${f(hx + t)} ${f(fy(y))} l S`);
        else for (let hy = y; hy < y + h - t; hy += 4) ops.push(`${f(x)} ${f(fy(hy + t))} m ${f(x + w)} ${f(fy(hy))} l S`);
      }
    } else if (style === "stroke") {
      if (horizontal) ops.push(`${f(x)} ${f(fy(y + h / 2))} m ${f(x + w)} ${f(fy(y + h / 2))} l S`);
      else ops.push(`${f(x + w / 2)} ${f(fy(y))} m ${f(x + w / 2)} ${f(fy(y + h))} l S`);
    }
  }
  if (style === "fill") head = `${grey} g`;
  else if (style === "stroke") head = `0 G ${strokePt} w`;
  else head = "0 G 0.5 w";
  const swings = doors ? doorSwings(doors, t) : "";
  const glazed = glazingLines(glazing, topGapPt, t);
  return `${head}\n${ops.join("\n")}${swings ? "\nq 0 G 1 w\n" + swings + "\nQ" : ""}${glazed ? "\n" + glazed : ""}`;
}

/**
 * A second building beside the house, turned `angle` degrees about its own corner: four filled walls of the house's thickness (200 x 100 pt, 7 m x 3.5 m at 1:100), no openings.
 * It stands clear of the house to the right, the way a separate block or an angled wing is drawn on a site plan. Counted in the walls drawn: 4.
 */
function wingBody({ angle, thicknessMm = 212 }) {
  const t = thicknessMm / MM_PER_PT, L = 200, D = 100, rad = (angle * Math.PI) / 180, c = Math.cos(rad), s = Math.sin(rad);
  const rects = [[0, 0, L, t], [0, D - t, L, t], [0, 0, t, D], [L - t, 0, t, D]];
  return `q ${f(c * 1000) / 1000} ${f(s * 1000) / 1000} ${f(-s * 1000) / 1000} ${f(c * 1000) / 1000} 950 ${f(fy(300))} cm\n0 g\n${rects.map(([x, y, w, h]) => `${f(x)} ${f(y)} ${f(w)} ${f(h)} re f`).join("\n")}\nQ`;
}

/**
 * A busy sheet: `count` tiny hollow squares (0.6 pt, 21 mm at 1:100, no wall) on a 2 pt grid around the house and the title, the way hatching, terrain symbols, furniture and
 * dimension ticks fill a real CAD export. Written once per sheet; they are drawing shapes the trace has to sort through and none of them is a wall.
 */
function noiseBody(count) {
  const ops = [];
  for (let row = 0; ops.length < count && row < 420; row++) {
    for (let column = 0; ops.length < count && column < 595; column++) {
      const x = 4 + column * 2, y = 4 + row * 2;
      if (x > 190 && x < 850 && y > 140 && y < 600) continue;       // the house
      if (x > 880 && y > 760 && y < 815) continue;                  // the title and the printed scale
      ops.push(`${f(x)} ${f(fy(y))} 0.6 0.6 re S`);
    }
  }
  return `q 0 G 0.1 w\n${ops.join("\n")}\nQ\n`;
}

/** The whole page as a raw PDF: the drawing (optionally rotated about the house centre), then the title and the printed scale, never rotated. */
export function pdfFor(variant) {
  const angle = variant.angle ?? 0, cx = X0 + WW / 2, cy = fy(Y0 + HH / 2);
  const rad = (angle * Math.PI) / 180, c = Math.cos(rad), s = Math.sin(rad);
  const body = drawing(variant);
  const placed = angle
    ? `q ${f(c * 1000) / 1000} ${f(s * 1000) / 1000} ${f(-s * 1000) / 1000} ${f(c * 1000) / 1000} ${f(cx - c * cx + s * cy)} ${f(cy - s * cx - c * cy)} cm\n${body}\nQ`
    : body;
  const text = (x, y, size, label) => `BT /F1 ${size} Tf ${x} ${fy(y)} Td (${label}) Tj ET`;
  const wallT = (variant.thicknessMm ?? 212) / MM_PER_PT;
  const cornerTag = variant.cornerDoor === "tag" ? `${text(X0 + wallT + 2, Y0 + wallT + 24, 9, "870")}\n${text(X0 + wallT + 2, Y0 + wallT + 34, 9, "@ 2040")}` : "";
  // marks ("D1") beside the openings and an opening schedule table (header, one row per mark) in the bottom-left corner: the other way a sheet says what its openings are.
  const marks = variant.marks ? tagText(variant.marks, variant.strayMark, wallT, text) : "";
  const schedule = variant.schedule ? [text(60, 690, 9, "MARK TYPE HEIGHT WIDTH"), ...variant.schedule.map((row, i) => text(60, 702 + 12 * i, 9, row))].join("\n") : "";
  // shorthand: a drawing office's "<height>-<width><code>" tags in decimetres ("12-28asw"), at the same spots as the size tags; strayShorthand is one far from every opening.
  const shorthand = variant.shorthand || variant.strayShorthand ? tagText(variant.shorthand, variant.strayShorthand, wallT, text) : "";
  const tags = [tagText(variant.tags, variant.stray, wallT, text), cornerTag, marks, schedule, shorthand].filter(Boolean).join("\n");
  // dimensions: the overall dimensions a plan prints beside the house, 22580 above it and 15520 to its left (the house is 22,579 x 15,523 mm at 1:100); "wrong" prints two that are not the house's.
  const dimensionText = variant.dimensions ? [text(X0 + WW / 2 - 14, Y0 - 22, 10, variant.dimensions === "wrong" ? "18000" : "22580"), text(X0 - 52, Y0 + HH / 2, 10, variant.dimensions === "wrong" ? "9000" : "15520")].join("\n") : "";
  const wing = variant.wing === undefined ? "" : `${wingBody({ angle: variant.wing, thicknessMm: variant.thicknessMm })}\n`;
  const busy = variant.noiseShapes ? noiseBody(variant.noiseShapes) : "";
  const content = `${placed}\n${wing}${busy}0 g\n${text(900, 780, 14, "GROUND FLOOR PLAN")}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n${tags ? tags + "\n" : ""}${dimensionText ? dimensionText + "\n" : ""}`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  // extraSheets: more pages after the plan, each only a title and a line of notes (no printed scale), the way a cover sheet or a schedule is: sheets the scale check cannot read.
  const titles = ["COVER SHEET AND DRAWING LIST", "WINDOW SCHEDULE NOTES", "GENERAL NOTES"];
  const kids = [3];
  for (let k = 0; k < (variant.extraSheets ?? 0); k++) {
    const body = `${text(100, 100, 24, titles[k % titles.length])}\n${text(100, 140, 12, "SHEET " + (k + 2))}\n`;
    const pageNumber = objs.length + 1;
    kids.push(pageNumber);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${pageNumber + 1} 0 R /Resources << /Font << /F1 5 0 R >> >> >>`, `<< /Length ${body.length} >>\nstream\n${body}endstream`);
  }
  // upperFloors: more plan sheets after the others, each the house's four outer walls only (a first-floor plan over the same footprint), titled and scaled like the ground floor.
  const floorNames = ["FIRST FLOOR PLAN", "SECOND FLOOR PLAN", "THIRD FLOOR PLAN"];
  for (let k = 0; k < (variant.upperFloors ?? 0); k++) {
    const tt = (variant.thicknessMm ?? 212) / MM_PER_PT;
    const outer = [[X0, Y0, WW, tt], [X0, Y0 + HH - tt, WW, tt], [X0, Y0, tt, HH], [X0 + WW - tt, Y0, tt, HH]];
    const body = `${busy}0 g\n${outer.map(([x, y, w, h]) => `${f(x)} ${f(fy(y + h))} ${f(w)} ${f(h)} re f`).join("\n")}\n${text(900, 780, 14, floorNames[k % floorNames.length])}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n`;
    const pageNumber = objs.length + 1;
    kids.push(pageNumber);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${pageNumber + 1} 0 R /Resources << /Font << /F1 5 0 R >> >> >>`, `<< /Length ${body.length} >>\nstream\n${body}endstream`);
  }
  // roofSheet: one more plan-sized page titled PROPOSED ROOF PLAN and scaled like the others, whose roof sheeting is `roofSheet` long parallel strokes 120 mm apart in blocks of 60: the paired-line
  // reader pairs them into hundreds of 'walls', the way a real roof plan reads.
  if (variant.roofSheet) {
    const strokes = [];
    for (let i = 0; i < variant.roofSheet; i++) {
      const block = Math.floor(i / 60), within = i % 60, x = 8 + (block % 5) * 215 + within * 3.4, y = 8 + Math.floor(block / 5) * 45;
      strokes.push(`${f(x)} ${f(fy(y))} m ${f(x)} ${f(fy(y + 40))} l S`);
    }
    const body = `q 0 G 0.3 w
${strokes.join(" ")}
Q
0 g
${text(900, 780, 14, "PROPOSED ROOF PLAN")}
${text(900, 800, 12, "SCALE 1:100 @ A3")}
`;
    const pageNumber = objs.length + 1;
    kids.push(pageNumber);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${pageNumber + 1} 0 R /Resources << /Font << /F1 5 0 R >> >> >>`, `<< /Length ${body.length} >>
stream
${body}endstream`);
  }
  if (kids.length > 1) objs[1] = `<< /Type /Pages /Kids [${kids.map((n) => `${n} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  let pdf = "%PDF-1.4\n"; const offsets = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

/** The matrix: one dimension varied at a time around the plan the engine is known to read (black fill, 212 mm walls, no rotation), plus style by rotation. */
export function cases() {
  const out = [];
  const add = (group, name, variant, typedMm = null) => out.push({ group, name, variant, typedMm });
  for (const grey of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) add("fill shade", `fill grey ${grey}`, { style: "fill", grey });
  for (const mm of [40, 60, 70, 90, 140, 212, 300, 380, 400, 450, 600, 700]) add("wall thickness (black fill)", `fill ${mm} mm`, { style: "fill", thicknessMm: mm });
  for (const mm of [60, 70, 90, 140, 212, 300, 380, 420, 600]) add("double line (gap = thickness)", `double ${mm} mm`, { style: "double", thicknessMm: mm });
  for (const mm of [90, 212, 420]) add("outline and hatch", `outline ${mm} mm`, { style: "outline", thicknessMm: mm });
  for (const mm of [90, 212, 420]) add("outline and hatch", `hatch ${mm} mm`, { style: "hatch", thicknessMm: mm });
  for (const pt of [0.25, 0.5, 1, 2, 4, 6, 12]) add("single stroke (centre line, width in points)", `stroke ${pt} pt`, { style: "stroke", strokePt: pt });
  // Wave 1: the same single lines, with the wall thickness the person types (never read from the line weight).
  for (const pt of [0.5, 6, 12]) add("single stroke with a typed wall thickness (212 mm)", `stroke ${pt} pt, typed 212 mm`, { style: "stroke", strokePt: pt }, 212);
  for (const mm of [60, 150, 300, 400]) add("single stroke with a typed wall thickness (varied)", `stroke 2 pt, typed ${mm} mm`, { style: "stroke", strokePt: 2 }, mm);
  add("openings (door swings drawn on the gaps)", "no door swings", { style: "fill", doors: [false, false, false] });
  add("openings (door swings drawn on the gaps)", "door swings on 1 of 3 gaps", { style: "fill", doors: [true, false, false] });
  add("openings (door swings drawn on the gaps)", "door swings on 2 of 3 gaps", { style: "fill", doors: [true, true, false] });
  add("openings (door swings drawn on the gaps)", "door swings on all 3 gaps", { style: "fill", doors: [true, true, true] });
  // Wave 5: the window and door tags a sheet prints beside its openings give them their kind and size (the gaps are 2822, 2822 and 3316 mm wide, so the tags state widths of about that).
  add("openings (window and door tags beside the gaps)", "no tags", { style: "fill", tags: [null, null, null] });
  add("openings (window and door tags beside the gaps)", "tags on all 3 gaps", { style: "fill", tags: ["1200H -2800W ASW", "2800 @ 2040", "900H -3300W ASW"] });
  add("openings (window and door tags beside the gaps)", "tags on 2 gaps and a tag away from every gap", { style: "fill", tags: ["1200H -2800W ASW", null, "900H -3300W ASW"], stray: "1200H -1510W ASW" });
  // Wave 5b: a door beside a wall piece too short for the wall reader is no gap it can see; a tag that points to it brings it back (the tag text is written near the gap in the top wall).
  add("openings (a short wall piece beside the gap)", "short return, no tags", { style: "fill", thicknessMm: 90, shortReturn: true, tags: [null, null, null] });
  add("openings (a short wall piece beside the gap)", "short return, a tag beside the gap", { style: "fill", thicknessMm: 90, shortReturn: true, tags: ["1200H -2800W ASW", null, null] });
  // Marks beside the openings and an opening schedule listing them (the gaps are 2822, 2822 and 3316 mm wide): a mark sizes the opening it sits beside, only when the sheet prints no size tags.
  const rows = ["D1 DOOR 2040 2800", "W1 WINDOW 1200 2800", "W2 WINDOW 900 3300"];
  add("openings (marks and an opening schedule)", "marks beside the gaps, no schedule", { style: "fill", marks: ["D1", "W1", "W2"] });
  add("openings (marks and an opening schedule)", "schedule and a mark on all 3 gaps", { style: "fill", marks: ["D1", "W1", "W2"], schedule: rows });
  add("openings (marks and an opening schedule)", "schedule, marks on 2 gaps and a mark away from every gap", { style: "fill", marks: ["D1", null, "W2"], strayMark: "W1", schedule: rows });
  add("openings (marks and an opening schedule)", "schedule and printed size tags (the tags win)", { style: "fill", marks: ["D1", "W1", "W2"], schedule: rows, tags: ["1200H -2800W ASW", "2800 @ 2040", "900H -3300W ASW"] });
  for (const angle of [0, 15, 30, 45, 90]) add("orientation (black fill, 212 mm)", `fill rotated ${angle} deg`, { style: "fill", angle });
  for (const angle of [15, 45, 90]) add("orientation (double line, 212 mm)", `double rotated ${angle} deg`, { style: "double", angle });
  for (const angle of [15, 45, 90]) add("orientation (single stroke, 6 pt)", `stroke rotated ${angle} deg`, { style: "stroke", angle });
  // Wave 3: a separate block beside the house, turned about its own corner (4 more walls, 12 in all); read by turning the sheet back by the block's angle.
  for (const wing of [0, 15, 30, 45, 60, -20]) add("a block at another angle beside the house (black fill, 212 mm)", `house and block turned ${wing} deg`, { style: "fill", wing });
  // A door against a corner: no wall piece on the corner side along its own line. Found only when a tag of its width points to it (7 walls and 3 openings are drawn).
  // Which sheet is the plan: a second page titled PROPOSED ROOF PLAN whose roof sheeting is hundreds of parallel strokes reads, as paired lines, as 240 or 600 "walls"; the model must be of the plan (page 1).
  for (const strokes of [1200, 2400]) add("a roof plan of parallel strokes after the plan (90 mm walls)", `floor plan and a roof plan of ${strokes} strokes`, { style: "fill", thicknessMm: 90, roofSheet: strokes });
  for (const [label, dimensions] of [["the overall dimensions printed beside the house (22580 and 15520)", true], ["two printed dimensions that are not the house's (18000 and 9000)", "wrong"]]) add("dimension strings printed on the sheet", label, { style: "fill", dimensions });
  add("a door against a corner (90 mm walls)", "corner door with its tag", { style: "fill", thicknessMm: 90, cornerDoor: "tag" });
  add("a door against a corner (90 mm walls)", "corner door with no tag", { style: "fill", thicknessMm: 90, cornerDoor: "none" });
  // A window drawn as glazing: separate lines across the top wall's gap, jamb to jamb. With no tag and no swing arc, four or more across a gap no wider than 1600 mm make it a window;
  // fewer, lines that run on past the jambs, and a gap as wide as a sliding door leave it not classified; a printed tag wins over the lines. The top gap is 1500 mm (or 3000 mm where said).
  const glazedGroup = "openings (glazing lines drawn across the gap)";
  add(glazedGroup, "1500 mm gap, no lines", { style: "fill", topGapPt: 42.5 });
  add(glazedGroup, "1500 mm gap, 4 lines jamb to jamb", { style: "fill", topGapPt: 42.5, glazing: { lines: 4 } });
  add(glazedGroup, "1500 mm gap, 3 lines jamb to jamb", { style: "fill", topGapPt: 42.5, glazing: { lines: 3 } });
  add(glazedGroup, "1500 mm gap, 4 lines that run on 10 pt past both jambs", { style: "fill", topGapPt: 42.5, glazing: { lines: 4, runOn: 10 } });
  add(glazedGroup, "3000 mm gap, 4 lines jamb to jamb (a sliding door's width)", { style: "fill", topGapPt: 85, glazing: { lines: 4 } });
  add(glazedGroup, "1500 mm gap, 4 lines and a printed window tag (the tag wins)", { style: "fill", topGapPt: 42.5, glazing: { lines: 4 }, tags: ["900H -1500W ASW", null, null] });
  add(glazedGroup, "1500 mm gap with 4 lines, and 4 lines across the 2822 mm bottom gap", { style: "fill", topGapPt: 42.5, glazing: { lines: 4, bottom: true } });
  // A drawing office's shorthand tags, "<height>-<width><code>" in decimetres, beside the three gaps (2822, 2822 and 3316 mm wide): only a code known to mean a door or a window counts, a tag
  // never makes a gap, a roller, sectional or panelift door sets no head for the sheet, and a sheet that prints size tags keeps only those.
  const shorthandGroup = "openings (shorthand tags beside the gaps)";
  add(shorthandGroup, "shorthand on all 3 gaps (12-28asw, 21-28SD, 09-33asw)", { style: "fill", shorthand: ["12-28asw", "21-28SD", "09-33asw"] });
  add(shorthandGroup, "a roller door and a sliding window, the third gap untagged", { style: "fill", shorthand: ["30-28roller door", "12-28asw", null] });
  add(shorthandGroup, "a width and CSD on the next line (2800 CSD), a window beside the second gap", { style: "fill", shorthand: ["2800 CSD", "12-28asw", null] });
  add(shorthandGroup, "codes that map to nothing (21-28R, 12-28xyz, 09-33 R)", { style: "fill", shorthand: ["21-28R", "12-28xyz", "09-33 R"] });
  add(shorthandGroup, "a printed size tag and shorthand on the same sheet (the printed tag wins)", { style: "fill", tags: ["1200H -2800W ASW", null, null], shorthand: [null, "21-28SD", "09-33asw"] });
  add(shorthandGroup, "a shorthand tag away from every gap", { style: "fill", strayShorthand: "12-28asw" });
  add(shorthandGroup, "a shorthand tag beside a gap a short wall piece hides (no gap is made from it)", { style: "fill", thicknessMm: 90, shortReturn: true, shorthand: ["12-28asw", null, null] });
  // Review fixes: an opening schedule's marks come before shorthand, and a tag beside a gap of another width is not called missing.
  add(shorthandGroup, "a schedule with marks and a shorthand note on the same sheet (the schedule wins)", { style: "fill", marks: ["D1", "W1", "W2"], schedule: rows, strayShorthand: "21-48 PANELIFT DOOR" });
  add(shorthandGroup, "a shorthand tag of another width beside a gap (counted beside, not missing)", { style: "fill", shorthand: ["12-14asw", null, null] });
  return out;
}

export function runCase(variant, name, wallThicknessMm = null) {
  const buf = pdfFor(variant);
  const input = JSON.stringify({ pdfBase64: buf.toString("base64"), sha256: createHash("sha256").update(buf).digest("hex"), name: `${name}.pdf`, ...(wallThicknessMm === null ? {} : { wallThicknessMm }) });
  const started = Date.now();
  const r = spawnSync("python", ["-B", "-m", "xray.plan_trace_protocol"], { input, encoding: "utf8", env: { ...process.env, PYTHONPATH: "engine/python", PYTHONIOENCODING: "utf-8" }, maxBuffer: 64 * 1024 * 1024 });
  let json = null; try { json = JSON.parse(r.stdout); } catch { /* handled below */ }
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  if (json?.scene) {
    const s = json.scene.summary;
    const walls = s.wallRuns, openings = s.openings;
    const drawnWalls = TRUTH.walls + (variant.wing === undefined ? 0 : 4) - (variant.cornerDoor ? 1 : 0);
    const verdict = walls === drawnWalls && openings === TRUTH.openings ? "read" : walls > 0 ? "read with different counts" : "walls not found";
    return { verdict, walls, openings, doors: s.doors ?? null, windows: s.windows ?? s.ruleConfirmedWindows ?? null, tags: s.openingTags ?? null, dimensionCheck: s.dimensionCheck ? { checked: s.dimensionCheck.checked, agree: s.dimensionCheck.agree.map((a) => a.axis) } : null, unclassifiedOpenings: s.unclassifiedOpenings ?? null, readMode: s.readMode ?? null, thicknessMedianMm: s.thicknessMm?.median ?? null, scale: s.calibration?.value ?? null, scaleVerified: s.calibration?.verified ?? null, seconds, message: null };
  }
  const message = String(json?.error ?? json?.message ?? r.stderr ?? "no answer").replace(/\s+/g, " ").slice(0, 220);
  if (json?.code === "needs-wall-thickness") {
    return { verdict: "asks for a wall thickness", walls: null, openings: null, readMode: null, thicknessMedianMm: null, scale: null, scaleVerified: null, seconds, message: `${json.strokedLines} single lines; suggests ${json.suggestedThicknessMm ?? "nothing"}${json.suggestedThicknessMm ? " mm" : ""}` };
  }
  return { verdict: "refused", walls: null, openings: null, readMode: null, thicknessMedianMm: null, scale: null, scaleVerified: null, seconds, message };
}

function markdown(results) {
  const lines = ["# Plan-to-3D coverage matrix (Topic 4, wave 0)", "",
    "Synthetic plans only: the same house every time (8 wall segments, 3 openings, A3, printed `SCALE 1:100 @ A3`), one thing changed per row. Each plan goes straight through `python -m xray.plan_trace_protocol`.",
    "Verdicts: **read** (8 walls and 3 openings, as drawn), **read with different counts** (some walls found, not the drawn numbers), **walls not found**, **asks for a wall thickness** (single lines: the engine asks the person how thick the walls are and suggests the drawn line weight when it is a usable thickness), **refused** (the engine said no, with its words).",
    "Regenerate: `node proof/growth/2026-10-26-plan-coverage/matrix.mjs` from the repository root. The numbers are the engine's, not hand-written.", ""];
  const groups = [...new Set(results.map((r) => r.group))];
  const counts = { read: 0, other: 0 };
  for (const group of groups) {
    lines.push(`## ${group}`, "", "| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |", "|---|---|---|---|---|---|---|---|---|");
    for (const r of results.filter((x) => x.group === group)) {
      r.verdict === "read" ? counts.read++ : counts.other++;
      lines.push(`| ${r.name} | ${r.verdict} | ${r.walls ?? "-"} | ${r.openings ?? "-"}${r.doors === null || r.doors === undefined ? "" : ` (${r.doors} / ${r.windows} / ${r.unclassifiedOpenings})`} | ${r.readMode ?? "-"} | ${r.thicknessMedianMm ?? "-"} | ${r.scale ?? "-"}${r.scaleVerified ? " (verified)" : ""} | ${r.dimensionCheck ? (r.dimensionCheck.agree.length ? `agrees: ${r.dimensionCheck.agree.join(", ")}` : `${r.dimensionCheck.checked} read, none agrees`) : "-"} | ${r.message ? r.message.replace(/\|/g, "/") : ""} |`);
    }
    lines.push("");
  }
  lines.push(`**Total:** ${results.length} plans; ${counts.read} read as drawn, ${counts.other} not.`, "");
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
  const chosen = cases().filter((c) => !only || c.name.includes(only));
  const results = [];
  for (const c of chosen) {
    const r = { group: c.group, name: c.name, variant: c.variant, ...runCase(c.variant, c.name, c.typedMm) };
    results.push(r);
    console.log(c.name.padEnd(28), r.verdict.padEnd(28), `walls ${r.walls ?? "-"} openings ${r.openings ?? "-"} mode ${r.readMode ?? "-"} thickness ${r.thicknessMedianMm ?? "-"}`, r.message ? "| " + r.message.slice(0, 110) : "");
  }
  if (!only) {
    const here = dirname(fileURLToPath(import.meta.url));
    writeFileSync(join(here, "matrix.json"), JSON.stringify({ schema: "xray.plan-coverage-matrix/v1", truth: TRUTH, results }, null, 2) + "\n");
    writeFileSync(join(here, "MATRIX.md"), markdown(results));
    console.log(`wrote matrix.json and MATRIX.md (${results.length} plans)`);
  }
}
