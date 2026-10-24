// Writes a deterministic synthetic 3-page PDF: page 1 and 3 print a large title and small notes; page 2 prints no text at all (a scanned-sheet stand-in).
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const pages = [
  ["BT /F1 28 Tf 60 520 Td (Synthetic ground floor plan) Tj ET", "BT /F1 9 Tf 60 60 Td (Scale 1:100 - synthetic fixture) Tj ET", "100 200 m 500 200 l S", "100 200 m 100 420 l S"],
  ["100 150 m 500 150 l S", "100 150 m 300 450 l S", "500 150 m 300 450 l S"],
  ["BT /F1 28 Tf 60 520 Td (Synthetic roof plan) Tj ET", "BT /F1 9 Tf 60 60 Td (Drawn for tests only) Tj ET", "100 200 m 500 420 l S"],
];
const objects = []; const add = (b) => { objects.push(b); return objects.length; };
const catalog = add(""), pagesId = add(""), kids = [];
for (const ops of pages) {
  const stream = ops.join("\n");
  const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 600 600] /Contents ${content} 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>`));
}
objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${pages.length} >>`;
let out = "%PDF-1.4\n"; const offsets = [];
objects.forEach((b, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
const xref = out.length;
out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
const target = join(dirname(fileURLToPath(import.meta.url)), "synthetic-titled-3-page.pdf");
writeFileSync(target, out, "latin1");
console.log(target, createHash("sha256").update(Buffer.from(out, "latin1")).digest("hex"));
