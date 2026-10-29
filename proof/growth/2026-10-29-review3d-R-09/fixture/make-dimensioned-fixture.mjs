// R-09 (w-services, 2026-10-29): a copy of proof/growth/2026-10-25-plan-trace-always-ask/fixture/make-fixture.mjs that also prints the plan's two
// overall dimensions as text outside the walls, as a real plan does: "22578" above the walls (their width, 640 pt at 1:100 = 640 x 25.4 / 72 x 100
// = 22577.8 mm) and "15522" to their left (their depth, 440 pt = 15522.2 mm). The engine compares these with the traced walls (dimension check), so
// the 3D measurement can name the scale's agreement with the sheet's own figures. Writes Synthetic-Dimensioned-Plan.pdf. Synthetic: no customer drawing.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 1191, H = 842; // A3 landscape in points
const rects = [];
const wall = (x, y, w, h) => rects.push(`${x} ${H - y - h} ${w} ${h} re f`);
const T = 6, X0 = 200, Y0 = 150, WW = 640, HH = 440;
wall(X0, Y0, 80, T); wall(X0 + 160, Y0, WW - 160, T);
wall(X0, Y0 + HH - T, 300, T); wall(X0 + 380, Y0 + HH - T, WW - 380, T);
wall(X0, Y0, T, HH); wall(X0 + WW - T, Y0, T, HH);
wall(X0 + 360, Y0 + T, T, 150); wall(X0 + 360, Y0 + 250, T, HH - 250 - T);
const text = (x, y, size, s) => `BT /F1 ${size} Tf ${x} ${H - y} Td (${s}) Tj ET`;
const content = `0 g\n${rects.join("\n")}\n${text(900, 780, 14, "GROUND FLOOR PLAN")}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n${text(505, 130, 10, "22578")}\n${text(150, 375, 10, "15522")}\n`;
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
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "Synthetic-Dimensioned-Plan.pdf"), pdf, "latin1");
console.log("wrote Synthetic-Dimensioned-Plan.pdf", pdf.length, "bytes");
