// Writes four extra synthetic PDFs for the refusal wording: the same house plan as the plan-styles fixtures, with a printed "SCALE 1:100 @ A3" note.
//   X1: walls as solid BLACK bands 12 pt thick (about 420 mm at 1:100): dark fills, but not a band 60 to 400 mm
//   X2: walls as solid 0.3-grey bands 12 pt thick: the same, in a tint the engine counts as dark
//   X3: a page with only a picture and the scale note (a stand-in for a scan): no vector shapes
//   X4: a page with only text and the scale note: no shapes at all
// Synthetic: no customer drawing.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 1191, H = 842;
const T = 12, X0 = 200, Y0 = 150, WW = 640, HH = 440;
const fy = (y) => H - y;
const text = (x, y, size, s) => `BT /F1 ${size} Tf ${x} ${fy(y)} Td (${s}) Tj ET`;
const walls = [
  [X0, Y0, 80, T], [X0 + 160, Y0, WW - 160, T],
  [X0, Y0 + HH - T, 300, T], [X0 + 380, Y0 + HH - T, WW - 380, T],
  [X0, Y0, T, HH], [X0 + WW - T, Y0, T, HH],
  [X0 + 360, Y0 + T, T, 150], [X0 + 360, Y0 + 250, T, HH - 250 - T],
];
const bands = (grey) => `${grey} g\n${walls.map(([x, y, w, h]) => `${x} ${fy(y + h)} ${w} ${h} re f`).join("\n")}\n0 g\n`;
const label = `${text(900, 780, 14, "GROUND FLOOR PLAN")}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n`;

function pdf(content, image = false) {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >>${image ? " /XObject << /Im1 6 0 R >>" : ""} >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  if (image) objs.push("<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 4 >>\nstream\n\u0000ÿÿ\u0000\nendstream");
  let out = "%PDF-1.4\n"; const offsets = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}

const dir = dirname(fileURLToPath(import.meta.url));
const files = {
  "Plan-Extra-X1-Black-Thick-Bands.pdf": pdf(bands(0) + label),
  "Plan-Extra-X2-Grey-Thick-Bands.pdf": pdf(bands(0.3) + label),
  "Plan-Extra-X3-Picture-Only.pdf": pdf(`q 400 0 0 300 300 300 cm /Im1 Do Q\n${label}`, true),
  "Plan-Extra-X4-Text-Only.pdf": pdf(`${text(300, 300, 24, "NOTES ONLY, NO DRAWING ON THIS SHEET")}\n${label}`),
};
for (const [name, body] of Object.entries(files)) { writeFileSync(join(dir, name), body, "latin1"); console.log("wrote", name, body.length, "bytes"); }
