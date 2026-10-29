// Two synthetic one-page A3 PDFs for the D-09 re-proof: issue P1 and issue P2 of one invented drawing, A-101.
// No customer content. P2 differs from P1 by an added internal wall line and its printed revision label.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const ISSUES = [
  { file: "Synthetic-D09-A101-P1.pdf", rev: "P1", date: "2026-01-02", extraWall: false },
  { file: "Synthetic-D09-A101-P2.pdf", rev: "P2", date: "2026-02-03", extraWall: true },
];
async function build(spec) {
  const fixed = new Date("2026-10-28T00:00:00.000Z");
  const doc = await PDFDocument.create();
  doc.setTitle(`Synthetic A-101 ${spec.rev}`); doc.setAuthor("X-Ray synthetic fixture"); doc.setProducer("pdf-lib"); doc.setCreator("make-fixture.mjs");
  doc.setCreationDate(fixed); doc.setModificationDate(fixed);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([1191, 842]);
  page.drawRectangle({ x: 20, y: 20, width: 1151, height: 802, borderWidth: 2, borderColor: rgb(0.1, 0.1, 0.12) });
  page.drawRectangle({ x: 200, y: 250, width: 600, height: 400, borderWidth: 4, borderColor: rgb(0.1, 0.1, 0.12) });
  if (spec.extraWall) page.drawLine({ start: { x: 500, y: 250 }, end: { x: 500, y: 650 }, thickness: 4, color: rgb(0.1, 0.1, 0.12) });
  page.drawText("SYNTHETIC BOUNDARY PLAN", { x: 40, y: 790, size: 24, font, color: rgb(0.1, 0.3, 0.7) });
  page.drawText(`DRAWING A-101   REVISION ${spec.rev}   ISSUED ${spec.date}`, { x: 40, y: 50, size: 20, font });
  const bytes = await doc.save({ useObjectStreams: false });
  writeFileSync(join(import.meta.dirname, spec.file), bytes);
  return { file: spec.file, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
}
if (import.meta.main) console.log(JSON.stringify(await Promise.all(ISSUES.map(build))));
