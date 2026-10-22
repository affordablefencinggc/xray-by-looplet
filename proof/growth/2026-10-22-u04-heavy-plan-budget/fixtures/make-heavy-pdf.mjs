// Writes a synthetic 13-page A1-ish vector drawing set with no source plan content: grids of lines, rectangles and a scale bar on every page.
// Deterministic (no randomness, no dates), so the file hash is stable. Usage: node make-heavy-pdf.mjs
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PAGES = 13, W = 2384, H = 1684, LINES_PER_PAGE = 3200;
const objects = [];
const add = (body) => { objects.push(body); return objects.length; };
const catalogId = add("");
const pagesId = add("");
const pageIds = [];
for (let p = 0; p < PAGES; p++) {
  const ops = ["0.4 w"];
  // A dense deterministic grid of short wall-like segments.
  for (let i = 0; i < LINES_PER_PAGE; i++) {
    const col = i % 80, row = Math.floor(i / 80);
    const x = 60 + col * 28 + (p % 5) * 3, y = 80 + row * 36 + (col % 3) * 2;
    ops.push(`${x} ${y} m ${x + 20 + ((i * 7) % 6)} ${y + ((i * 13) % 9)} l S`);
  }
  ops.push("1.6 w", "100 1650 m 1100 1650 l S");              // a scale bar of 1000 points near the top of the page
  ops.push("1.2 w", "60 40 600 60 re S", `1200 40 600 60 re S`);
  ops.push("BT /F1 18 Tf 80 1590 Td (SYNTHETIC HEAVY SHEET " + (p + 1) + " OF " + PAGES + ") Tj ET");
  const stream = ops.join("\n");
  const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${contentId} 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>`));
}
objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((i) => i + " 0 R").join(" ")}] /Count ${PAGES} >>`;
let out = "%PDF-1.4\n";
const offsets = [];
objects.forEach((body, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
const xref = out.length;
out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
const target = join(dirname(fileURLToPath(import.meta.url)), "synthetic-heavy-13-page.pdf");
writeFileSync(target, out, "latin1");
console.log(target, out.length, "bytes", createHash("sha256").update(Buffer.from(out, "latin1")).digest("hex"));
