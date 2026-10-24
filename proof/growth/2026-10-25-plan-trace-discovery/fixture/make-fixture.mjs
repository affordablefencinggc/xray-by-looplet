// Writes Synthetic-Cover-Then-Plan.pdf: page 1 is a cover sheet (text only, no scale), page 2 is a plan with wall bands and a printed
// "SCALE 1:100 @ A3". A real plan set looks like this: the plan is not sheet 1. Synthetic: no customer drawing.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 1191, H = 842;
const text = (x, y, size, s) => `BT /F1 ${size} Tf ${x} ${H - y} Td (${s}) Tj ET`;
const cover = `0 g\n${text(300, 300, 28, "PROJECT COVER SHEET")}\n${text(300, 340, 14, "Drawing register and notes. No plan on this sheet.")}\n`;
const rects = [];
const wall = (x, y, w, h) => rects.push(`${x} ${H - y - h} ${w} ${h} re f`);
const T = 6, X0 = 200, Y0 = 150, WW = 640, HH = 440;
wall(X0, Y0, 80, T); wall(X0 + 160, Y0, WW - 160, T);
wall(X0, Y0 + HH - T, 300, T); wall(X0 + 380, Y0 + HH - T, WW - 380, T);
wall(X0, Y0, T, HH); wall(X0 + WW - T, Y0, T, HH);
wall(X0 + 360, Y0 + T, T, 150); wall(X0 + 360, Y0 + 250, T, HH - 250 - T);
const plan = `0 g\n${rects.join("\n")}\n${text(900, 780, 14, "GROUND FLOOR PLAN")}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n`;
const objs = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>",
  `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 7 0 R >> >> >>`,
  `<< /Length ${cover.length} >>\nstream\n${cover}endstream`,
  `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>`,
  `<< /Length ${plan.length} >>\nstream\n${plan}endstream`,
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
];
let pdf = "%PDF-1.4\n"; const offsets = [];
objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const xref = pdf.length;
pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "Synthetic-Cover-Then-Plan.pdf"), pdf, "latin1");
console.log("wrote Synthetic-Cover-Then-Plan.pdf", pdf.length, "bytes");
