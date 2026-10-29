// Usage: node make-large-synthetic-pdf.mjs <out.pdf> [megabytes] [seed]
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
// A valid one-page synthetic PDF ("SYNTHETIC LARGE QA FIXTURE") padded with an unused stream of the
// given size, so reading and checking it takes long enough to see. The padding is deterministic
// (repeated SHA-256 blocks of a seed), so the same arguments give the same bytes.
const megabytes = Number(process.argv[3] ?? 45), seed = process.argv[4] ?? "qa";
const pad = Buffer.alloc(megabytes * 1024 * 1024);
let block = createHash("sha256").update(seed).digest();
for (let at = 0; at < pad.length; at += 32) { block.copy(pad, at); block = createHash("sha256").update(block).digest(); }
const parts = []; const offsets = []; let len = 0;
const push = (s) => { const b = Buffer.isBuffer(s) ? s : Buffer.from(s, "latin1"); parts.push(b); len += b.length; };
push("%PDF-1.4\n");
const obj = (n, body) => { offsets[n] = len; push(`${n} 0 obj\n`); push(body); push("\nendobj\n"); };
obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
const content = `BT /F1 18 Tf 72 720 Td (SYNTHETIC LARGE QA FIXTURE ${seed}) Tj ET 72 400 m 500 400 l S`;
obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>");
obj(4, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
obj(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
offsets[6] = len; push(`6 0 obj\n<< /Length ${pad.length} >>\nstream\n`); push(pad); push("\nendstream\nendobj\n");
const xref = len; push(`xref\n0 7\n0000000000 65535 f \n`); for (let i = 1; i <= 6; i++) push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
push(`trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
writeFileSync(process.argv[2], Buffer.concat(parts));
