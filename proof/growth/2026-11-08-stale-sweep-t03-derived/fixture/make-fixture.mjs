// Synthetic three-sheet plan for T-03. Every length is known exactly from the drawing instructions below, so totals can be checked
// against values that never pass through the app. Page units are PDF points; each page declares its own scale with a labelled bar.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { PAGE, BAR_PT, BAR_Y, SHEETS } from "./geometry.mjs";
const out = join(import.meta.dirname, "Synthetic-T03-Sheet-Set.pdf");
const fixed = new Date("2026-10-22T00:00:00.000Z");
const doc = await PDFDocument.create();
doc.setTitle("Synthetic T-03 sheet set"); doc.setAuthor("X-Ray synthetic fixture"); doc.setProducer("pdf-lib"); doc.setCreator("make-fixture.mjs");
doc.setCreationDate(fixed); doc.setModificationDate(fixed);
const bold = await doc.embedFont(StandardFonts.HelveticaBold), body = await doc.embedFont(StandardFonts.Helvetica);
const line = (page, a, b, t = 1.2, c = rgb(0.1, 0.1, 0.12)) => page.drawLine({ start: { x: a[0], y: PAGE.h - a[1] }, end: { x: b[0], y: PAGE.h - b[1] }, thickness: t, color: c });
SHEETS.forEach((sheet, i) => {
  const page = doc.addPage([PAGE.w, PAGE.h]);
  page.drawText(`SYNTHETIC T-03 - SHEET ${i + 1}: ${sheet.name.toUpperCase()}`, { x: 60, y: PAGE.h - 60, size: 24, font: bold });
  page.drawText(`Scale bar: ${BAR_PT} pt = ${sheet.barM} m`, { x: 100, y: PAGE.h - 150, size: 14, font: body });
  line(page, [100, BAR_Y], [100 + BAR_PT, BAR_Y], 2); line(page, [100, BAR_Y - 10], [100, BAR_Y + 10], 2); line(page, [100 + BAR_PT, BAR_Y - 10], [100 + BAR_PT, BAR_Y + 10], 2);
  if (sheet.rectangle) { const [[x0, y0], [x1, y1]] = sheet.rectangle; line(page, [x0, y0], [x1, y0], 2); line(page, [x1, y0], [x1, y1], 2); line(page, [x1, y1], [x0, y1], 2); line(page, [x0, y1], [x0, y0], 2); }
  if (sheet.run) for (let k = 0; k + 1 < sheet.run.length; k++) line(page, sheet.run[k], sheet.run[k + 1], 3, rgb(0.2, 0.3, 0.7));
  for (const [x, y] of sheet.posts) page.drawCircle({ x, y: PAGE.h - y, size: 6, borderWidth: 2, borderColor: rgb(0.8, 0.2, 0.2) });
});
const bytes = await doc.save({ useObjectStreams: false });
writeFileSync(out, bytes);
console.log(JSON.stringify({ file: "Synthetic-T03-Sheet-Set.pdf", bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }));
