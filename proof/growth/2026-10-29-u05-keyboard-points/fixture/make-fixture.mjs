// Builds the synthetic plan used by the U-05 keyboard journey: a 400 pt dimension line labelled 4000 (mm), and a room outline.
//   node make-fixture.mjs   (writes u05-synthetic-4m-plan.pdf next to this file)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
const doc = await PDFDocument.create();
doc.setTitle("U-05 synthetic 4 m plan"); doc.setCreator("X-Ray proof fixture"); doc.setProducer("pdf-lib");
doc.setCreationDate(new Date("2026-10-29T00:00:00Z")); doc.setModificationDate(new Date("2026-10-29T00:00:00Z"));
const page = doc.addPage([842, 595]);
const font = await doc.embedFont(StandardFonts.Helvetica);
const black = rgb(0, 0, 0);
page.drawLine({ start: { x: 221, y: 300 }, end: { x: 621, y: 300 }, thickness: 1.5, color: black });
page.drawLine({ start: { x: 221, y: 292 }, end: { x: 221, y: 308 }, thickness: 1, color: black });
page.drawLine({ start: { x: 621, y: 292 }, end: { x: 621, y: 308 }, thickness: 1, color: black });
page.drawText("4000", { x: 405, y: 310, size: 14, font, color: black });
page.drawRectangle({ x: 221, y: 120, width: 400, height: 140, borderColor: black, borderWidth: 1.5 });
page.drawText("SYNTHETIC PLAN - 4000 mm DIMENSION - NOT A REAL BUILDING", { x: 221, y: 540, size: 11, font, color: black });
writeFileSync(join(import.meta.dirname, "u05-synthetic-4m-plan.pdf"), await doc.save({ useObjectStreams: false }));
