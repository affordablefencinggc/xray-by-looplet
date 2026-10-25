// Writes Synthetic-Plan-With-Roof-Note-Sheet.pdf: sheet 1 is the printed-scale wall plan, sheet 2 is a notes sheet that carries the roof
// ("HIP ROOF", "ROOF PITCH 15 DEGREES"). A real plan set keeps the roof pitch on an elevations or notes sheet, so the tracer cites that second sheet
// next to the roof it builds on the plan sheet. Synthetic: no customer drawing.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 1191, H = 842;
const text = (x, y, size, s) => `BT /F1 ${size} Tf ${x} ${H - y} Td (${s}) Tj ET`;
const rects = [];
const wall = (x, y, w, h) => rects.push(`${x} ${H - y - h} ${w} ${h} re f`);
const T = 6, X0 = 200, Y0 = 150, WW = 640, HH = 440;
wall(X0, Y0, 80, T); wall(X0 + 160, Y0, WW - 160, T);
wall(X0, Y0 + HH - T, 300, T); wall(X0 + 380, Y0 + HH - T, WW - 380, T);
wall(X0, Y0, T, HH); wall(X0 + WW - T, Y0, T, HH);
wall(X0 + 360, Y0 + T, T, 150); wall(X0 + 360, Y0 + 250, T, HH - 250 - T);
const plan = `0 g\n${rects.join("\n")}\n${text(900, 780, 14, "GROUND FLOOR PLAN")}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n`;
const notes = `0 g\n${text(300, 200, 24, "ELEVATIONS AND NOTES")}\n${text(300, 260, 14, "HIP ROOF")}\n${text(300, 290, 14, "ROOF PITCH 15 DEGREES")}\n`;
const objs = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>",
  `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 7 0 R >> >> >>`,
  `<< /Length ${plan.length} >>\nstream\n${plan}endstream`,
  `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>`,
  `<< /Length ${notes.length} >>\nstream\n${notes}endstream`,
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
];
let pdf = "%PDF-1.4\n"; const offsets = [];
objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const xref = pdf.length;
pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "Synthetic-Plan-With-Roof-Note-Sheet.pdf"), pdf, "latin1");
console.log("wrote Synthetic-Plan-With-Roof-Note-Sheet.pdf", pdf.length, "bytes");
