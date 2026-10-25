// Writes four PDFs of the SAME synthetic house plan in four drafting styles, as raw PDF like the always-ask fixture generator does.
// Same wall layout as Synthetic-Printed-Scale-Plan.pdf: 8 wall segments and 3 openings, wall thickness 6 pt (about 212 mm at 1:100), A3 landscape,
// a printed "SCALE 1:100 @ A3" note. Synthetic: no customer drawing.
//   A: walls as solid filled bands            (the style the tracer is known to read)
//   B: walls as two thin parallel lines, nothing between them, ends open (double line, no fill)
//   C: walls as closed outline rectangles with diagonal hatch lines between the two long edges
//   D: walls as single thick stroked centre lines (stroke width 6 pt, no fill)
//   E: walls as single thin (0.5 pt) centre lines, nothing else (extra, not asked for)
//   G: walls as solid filled bands in light grey (0.7 g) instead of black (extra, not asked for)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 1191, H = 842;
const T = 6, X0 = 200, Y0 = 150, WW = 640, HH = 440;
// [x, y, w, h] in top-left page coordinates
const walls = [
  [X0, Y0, 80, T], [X0 + 160, Y0, WW - 160, T],
  [X0, Y0 + HH - T, 300, T], [X0 + 380, Y0 + HH - T, WW - 380, T],
  [X0, Y0, T, HH], [X0 + WW - T, Y0, T, HH],
  [X0 + 360, Y0 + T, T, 150], [X0 + 360, Y0 + 250, T, HH - 250 - T],
];
const fy = (y) => H - y; // flip to PDF coordinates
const f = (n) => String(Math.round(n * 100) / 100);
const text = (x, y, size, s) => `BT /F1 ${size} Tf ${x} ${fy(y)} Td (${s}) Tj ET`;

function style(name) {
  const ops = [];
  for (const [x, y, w, h] of walls) {
    const horizontal = w > h;
    if (name === "A" || name === "G") {
      ops.push(`${f(x)} ${f(fy(y + h))} ${f(w)} ${f(h)} re f`);
    } else if (name === "B") {
      // two long edges only, no end caps, no fill
      if (horizontal) { ops.push(`${f(x)} ${f(fy(y))} m ${f(x + w)} ${f(fy(y))} l S`, `${f(x)} ${f(fy(y + h))} m ${f(x + w)} ${f(fy(y + h))} l S`); }
      else { ops.push(`${f(x)} ${f(fy(y))} m ${f(x)} ${f(fy(y + h))} l S`, `${f(x + w)} ${f(fy(y))} m ${f(x + w)} ${f(fy(y + h))} l S`); }
    } else if (name === "C") {
      ops.push(`${f(x)} ${f(fy(y + h))} ${f(w)} ${f(h)} re S`);
      if (horizontal) for (let hx = x; hx < x + w - T; hx += 4) ops.push(`${f(hx)} ${f(fy(y + h))} m ${f(hx + T)} ${f(fy(y))} l S`);
      else for (let hy = y; hy < y + h - T; hy += 4) ops.push(`${f(x)} ${f(fy(hy + T))} m ${f(x + w)} ${f(fy(hy))} l S`);
    } else if (name === "D" || name === "E") {
      if (horizontal) ops.push(`${f(x)} ${f(fy(y + h / 2))} m ${f(x + w)} ${f(fy(y + h / 2))} l S`);
      else ops.push(`${f(x + w / 2)} ${f(fy(y))} m ${f(x + w / 2)} ${f(fy(y + h))} l S`);
    }
  }
  const head = name === "A" ? "0 g" : name === "G" ? "0.7 g" : name === "D" ? `0 G ${T} w` : "0 G 0.5 w";
  return `${head}\n${ops.join("\n")}`;
}

function pdfFor(name) {
  const content = `${style(name)}\n0 g\n${text(900, 780, 14, "GROUND FLOOR PLAN")}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n"; const offsets = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}

const dir = dirname(fileURLToPath(import.meta.url));
const files = { A: "Plan-Style-A-Solid-Fill.pdf", B: "Plan-Style-B-Double-Line.pdf", C: "Plan-Style-C-Hatched-Outline.pdf", D: "Plan-Style-D-Thick-Stroke.pdf", E: "Plan-Style-E-Thin-Single-Line.pdf", G: "Plan-Style-G-Light-Grey-Fill.pdf" };
for (const [k, file] of Object.entries(files)) { const pdf = pdfFor(k); writeFileSync(join(dir, file), pdf, "latin1"); console.log("wrote", file, pdf.length, "bytes"); }
