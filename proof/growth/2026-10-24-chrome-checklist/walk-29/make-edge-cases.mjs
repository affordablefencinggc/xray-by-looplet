// Re-walk 29: four extra synthetic PDFs that reach the refusal's other branches. Same house plan and "SCALE 1:100 @ A3" note as the plan-styles fixtures
// (proof/growth/2026-10-26-plan-styles/fixture/make-styles.mjs), written as raw PDF. Synthetic only: no customer drawing.
//   X1: walls as black filled bands 12 pt thick (about 420 mm at 1:100), over the 400 mm limit
//   X2: walls as 0.3 grey filled bands 12 pt thick: dark enough for the engine to read as a fill, but over the thickness limit
//   X3: no vector shapes, one embedded picture of the plan (a "scan") plus the printed scale note
//   X4: no shapes and no picture, only the title and the printed scale note
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1191, H = 842, X0 = 200, Y0 = 150, WW = 640, HH = 440;
const wallsOf = (T) => [
  [X0, Y0, 80, T], [X0 + 160, Y0, WW - 160, T],
  [X0, Y0 + HH - T, 300, T], [X0 + 380, Y0 + HH - T, WW - 380, T],
  [X0, Y0, T, HH], [X0 + WW - T, Y0, T, HH],
  [X0 + 360, Y0 + T, T, 150], [X0 + 360, Y0 + 250, T, HH - 250 - T],
];
const fy = (y) => H - y;
const f = (n) => String(Math.round(n * 100) / 100);
const text = (x, y, size, s) => `BT /F1 ${size} Tf ${x} ${fy(y)} Td (${s}) Tj ET`;
const notes = `0 g\n${text(900, 780, 14, "GROUND FLOOR PLAN")}\n${text(900, 800, 12, "SCALE 1:100 @ A3")}\n`;
const fills = (grey, T) => `${grey} g\n` + wallsOf(T).map(([x, y, w, h]) => `${f(x)} ${f(fy(y + h))} ${f(w)} ${f(h)} re f`).join("\n") + "\n";

// A 64 x 44 one-bit-per-byte grey picture of the same plan outline, drawn over the plan area (a stand-in for a scanned sheet).
function scanImage() {
  const iw = 64, ih = 44, px = Buffer.alloc(iw * ih, 255);
  for (let x = 0; x < iw; x++) { px[x] = 0; px[(ih - 1) * iw + x] = 0; }
  for (let y = 0; y < ih; y++) { px[y * iw] = 0; px[y * iw + iw - 1] = 0; px[y * iw + 36] = y < 15 || y > 25 ? 0 : 255; }
  return { iw, ih, data: px.toString("latin1") };
}

function pdf(content, image) {
  const resources = image ? "<< /Font << /F1 5 0 R >> /XObject << /Im1 6 0 R >> >>" : "<< /Font << /F1 5 0 R >> >>";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources ${resources} >>`,
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  if (image) objs.push(`<< /Type /XObject /Subtype /Image /Width ${image.iw} /Height ${image.ih} /ColorSpace /DeviceGray /BitsPerComponent 8 /Length ${image.data.length} >>\nstream\n${image.data}\nendstream`);
  let out = "%PDF-1.4\n"; const offsets = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}

const outDir = process.argv[2] ?? import.meta.dirname;
const files = {
  "Edge-X1-Black-Fill-420mm.pdf": pdf(fills("0", 12) + notes),
  "Edge-X2-Grey-0.3-Fill-420mm.pdf": pdf(fills("0.3", 12) + notes),
  "Edge-X3-Scanned-Picture.pdf": pdf(`q ${WW} 0 0 ${HH} ${X0} ${fy(Y0 + HH)} cm /Im1 Do Q\n` + notes, scanImage()),
  "Edge-X4-Text-Only.pdf": pdf(notes),
};
for (const [name, body] of Object.entries(files)) { writeFileSync(join(outDir, name), body, "latin1"); console.log("wrote", name, body.length, "bytes"); }
