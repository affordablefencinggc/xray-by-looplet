// Generates the synthetic 3-page D-14 plan. No customer content: labels, a grid and one marked detail per page.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const out = join(import.meta.dirname, "Synthetic-D14-Plan.pdf");
const fixed = new Date("2026-10-21T00:00:00.000Z");
const doc = await PDFDocument.create();
doc.setTitle("Synthetic D-14 saved-view plan"); doc.setAuthor("X-Ray synthetic fixture"); doc.setProducer("pdf-lib"); doc.setCreator("make-fixture.mjs");
doc.setCreationDate(fixed); doc.setModificationDate(fixed);
const font = await doc.embedFont(StandardFonts.HelveticaBold), body = await doc.embedFont(StandardFonts.Helvetica);
const details = [
  { label: "DETAIL A - TITLE BLOCK", x: 980, y: 90, colour: rgb(0.85, 0.2, 0.2) },
  { label: "DETAIL B - STAIR", x: 220, y: 620, colour: rgb(0.1, 0.5, 0.2) },
  { label: "DETAIL C - DRAINAGE PIT", x: 760, y: 560, colour: rgb(0.15, 0.3, 0.8) },
];
for (let index = 0; index < 3; index++) {
  const page = doc.addPage([1191, 842]);
  for (let x = 40; x <= 1151; x += 50) page.drawLine({ start: { x, y: 40 }, end: { x, y: 802 }, thickness: 0.4, color: rgb(0.8, 0.82, 0.86) });
  for (let y = 40; y <= 802; y += 50) page.drawLine({ start: { x: 40, y }, end: { x: 1151, y }, thickness: 0.4, color: rgb(0.8, 0.82, 0.86) });
  page.drawRectangle({ x: 40, y: 40, width: 1111, height: 762, borderWidth: 2, borderColor: rgb(0.1, 0.1, 0.12) });
  page.drawText(`SYNTHETIC D-14 PLAN - PAGE ${index + 1} OF 3`, { x: 70, y: 760, size: 28, font });
  page.drawText("Synthetic fixture for saved-view acceptance. Not a real site.", { x: 70, y: 735, size: 12, font: body });
  const d = details[index];
  page.drawCircle({ x: d.x, y: d.y, size: 60, borderWidth: 4, borderColor: d.colour });
  page.drawText(d.label, { x: d.x - 90, y: d.y - 85, size: 16, font, color: d.colour });
  page.drawText(String(index + 1), { x: d.x - 14, y: d.y - 16, size: 44, font, color: d.colour });
}
const bytes = await doc.save({ useObjectStreams: false });
writeFileSync(out, bytes);
console.log(JSON.stringify({ file: "Synthetic-D14-Plan.pdf", bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }));
