// Writes the synthetic fixtures for a junction that falls on an opening's jack and king studs. No customer drawing; "SCALE 1:100 @ A3" printed on each sheet.
//   Synthetic-Junction-Inside-90.pdf   the coverage matrix's house (proof/growth/2026-10-26-plan-coverage/matrix.mjs), 90 mm filled walls (90x45 studs): its inner wall meets the
//                                      bottom wall at 12.7 m, inside that wall's 2.8 m gap
//   Synthetic-Junction-Inside-70.pdf   the same with 70 mm walls (70x35 studs)
//   Synthetic-Junction-Beside-90.pdf   a house of 90 mm walls whose top wall has a 2.8 m gap, with a cross wall meeting the top wall 0.18 m beyond the gap's right jamb: on the
//                                      opening's jack and king studs (0.225 m from the jamb at most) but outside the opening, as on the real plan this case came from
//   Synthetic-Junction-Beside-70.pdf   the same with 70 mm walls, the cross wall 0.11 m beyond the jamb (the limit is 0.175 m)
//   node proof/growth/2026-10-30-framing-junction-studs/fixture/make-junction-sheds.mjs      (from the repository root)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const W = 1191, H = 842, MM_PER_PT = 35.28, X0 = 200, Y0 = 150, WW = 640, HH = 440;
const f = (n) => String(Math.round(n * 100) / 100);

/** A house of filled walls on an A3 page: the outer walls, the top wall with a gap from 80 to 160 pt, and a cross wall whose centre is `beyondPt` past the gap's right jamb. */
function besideSheet(thicknessMm, beyondPt) {
  const t = thicknessMm / MM_PER_PT;
  const rects = [[X0, Y0, 80, t], [X0 + 160, Y0, WW - 160, t], [X0, Y0 + HH - t, WW, t], [X0, Y0, t, HH], [X0 + WW - t, Y0, t, HH], [X0 + 160 + beyondPt - t / 2, Y0 + t, t, HH - 2 * t]];
  const text = (x, y, size, label) => `BT /F1 ${size} Tf ${x} ${H - y} Td (${label}) Tj ET`;
  const content = `0 g\n${rects.map(([x, y, w, h]) => `${f(x)} ${f(H - (y + h))} ${f(w)} ${f(h)} re f`).join("\n")}\n${text(900, 780, 14, "GROUND FLOOR PLAN")}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}endstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n"; const offsets = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

const sheets = {
  "Synthetic-Junction-Inside-90.pdf": pdfFor({ style: "fill", thicknessMm: 90 }),
  "Synthetic-Junction-Inside-70.pdf": pdfFor({ style: "fill", thicknessMm: 70 }),
  "Synthetic-Junction-Beside-90.pdf": besideSheet(90, 5),
  "Synthetic-Junction-Beside-70.pdf": besideSheet(70, 3),
};
for (const [name, bytes] of Object.entries(sheets)) { writeFileSync(join(here, name), bytes); console.log("wrote", name); }
