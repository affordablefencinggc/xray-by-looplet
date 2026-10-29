// Usage: node make-imperial-fixture.mjs <out.pdf>
// A synthetic two-page US Letter landscape PDF (792 x 612 pt) for U-11 delivery 3 (w-services, 2026-10-29). Nothing in it is a customer plan.
// Page 1 prints "SCALE: 1/4" = 1'-0"" and a 360 pt line labelled 20'-0": at 1/4 in = 1 ft (1:48), 360 pt = 5 in on paper = 240 in = 20 ft.
// Page 2 prints no scale. Line A is 400 pt, labelled 13' 1 1/2"; line B is 200 pt, half of A, so B is 78.75 in = 6' 6 3/4".
import { writeFileSync } from "node:fs";
const out = process.argv[2];
const pages = [
  "BT /F1 16 Tf 60 560 Td (SYNTHETIC IMPERIAL QA FIXTURE - NOT CUSTOMER SOURCE - SHEET 1) Tj ET\n" +
  "BT /F1 12 Tf 60 530 Td (SCALE: 1/4\" = 1'-0\") Tj ET\n" +
  "1 w 100 300 m 460 300 l S\nBT /F1 11 Tf 260 310 Td (20'-0\") Tj ET\n",
  "BT /F1 16 Tf 60 560 Td (SYNTHETIC IMPERIAL QA FIXTURE - SHEET 2 - NO PRINTED SCALE) Tj ET\n" +
  "1 w 100 400 m 500 400 l S\nBT /F1 11 Tf 270 410 Td (A  13' 1 1/2\") Tj ET\n" +
  "1 w 100 250 m 300 250 l S\nBT /F1 11 Tf 190 260 Td (B) Tj ET\n",
];
const objects = [];
objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
objects[2] = `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`;
pages.forEach((content, i) => {
  objects[3 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Contents ${4 + i * 2} 0 R /Resources << /Font << /F1 ${3 + pages.length * 2} 0 R >> >> >>`;
  objects[4 + i * 2] = `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}endstream`;
});
objects[3 + pages.length * 2] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
let pdf = "%PDF-1.4\n";
const offsets = [];
for (let n = 1; n < objects.length; n++) { offsets[n] = Buffer.byteLength(pdf, "latin1"); pdf += `${n} 0 obj\n${objects[n]}\nendobj\n`; }
const xref = Buffer.byteLength(pdf, "latin1");
pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n` + offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
writeFileSync(out, Buffer.from(pdf, "latin1"));
