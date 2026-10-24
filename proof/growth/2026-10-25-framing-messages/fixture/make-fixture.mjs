// Writes Synthetic-Many-Walls.pdf: a plan sheet with 600 separate short wall bands (30 x 20 grid) and a printed "SCALE 1:100 @ A3", so the
// tracer finds more wall runs than one wall-framing request can carry (500). Synthetic: no customer drawing.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 1191, H = 842;
const rects = [];
for (let row = 0; row < 20; row++) for (let col = 0; col < 30; col++) {
  const x = 40 + col * 36, y = 60 + row * 34;
  rects.push(`${x} ${H - y - 5} 28 5 re f`);
}
const text = (x, y, size, s) => `BT /F1 ${size} Tf ${x} ${H - y} Td (${s}) Tj ET`;
const content = `0 g\n${rects.join("\n")}\n${text(900, 780, 14, "GROUND FLOOR PLAN")}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n`;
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
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "Synthetic-Many-Walls.pdf"), pdf, "latin1");
console.log("wrote Synthetic-Many-Walls.pdf", pdf.length, "bytes");
