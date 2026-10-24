// Writes Synthetic-Unscaled-Plan.pdf: a one-page A3 landscape plan with wall poche (black filled bands), two door gaps and a window gap,
// a scale bar of 400 points, and NO printed scale text and no title block. The X-Ray engine cannot verify a scale for it, so the 3D
// tracer can only build the model from a scale the person locks in Takeoff. Synthetic: no customer drawing.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 1191, H = 842;
const rects = [];
const wall = (x, y, w, h) => rects.push(`${x} ${H - y - h} ${w} ${h} re f`);
const T = 14; // wall thickness in points
// outer shell 640 x 440 with a door gap on the bottom wall (x 300..380) and a window gap on the top wall (x 200..280)
const X0 = 200, Y0 = 150, WW = 640, HH = 440;
wall(X0, Y0, 80, T); wall(X0 + 160, Y0, WW - 160, T);            // top wall with a 80pt window gap
wall(X0, Y0 + HH - T, 300, T); wall(X0 + 380, Y0 + HH - T, WW - 380, T); // bottom wall with an 80pt door gap
wall(X0, Y0, T, HH); wall(X0 + WW - T, Y0, T, HH);                // left and right walls
wall(X0 + 360, Y0 + T, T, 150); wall(X0 + 360, Y0 + 250, T, HH - 250 - T); // partition with a 100pt door gap
const bar = `${100} ${H - 110} 400 2 re f`;
const content = `0 g\n${rects.join("\n")}\n${bar}\n`;
const objs = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << >> >>`,
  `<< /Length ${content.length} >>\nstream\n${content}endstream`,
];
let pdf = "%PDF-1.4\n"; const offsets = [];
objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const xref = pdf.length;
pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "Synthetic-Unscaled-Plan.pdf"), pdf, "latin1");
console.log("wrote Synthetic-Unscaled-Plan.pdf", pdf.length, "bytes");
