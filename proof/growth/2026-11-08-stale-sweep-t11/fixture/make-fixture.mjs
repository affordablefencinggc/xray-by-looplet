// Synthetic single-sheet plan for T-11: a 10 m x 7.5 m room with a printed scale bar and two marked openings.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { BAR_M, BAR_PT, BAR_Y, OPENING_A, OPENING_B, OUTER, PAGE } from "./geometry.mjs";

const out = join(import.meta.dirname, "Synthetic-T11-Room.pdf");
const fixed = new Date("2026-10-22T00:00:00.000Z");
const doc = await PDFDocument.create();
doc.setTitle("Synthetic T-11 room"); doc.setAuthor("X-Ray synthetic fixture"); doc.setProducer("pdf-lib"); doc.setCreator("make-fixture.mjs");
doc.setCreationDate(fixed); doc.setModificationDate(fixed);
const bold = await doc.embedFont(StandardFonts.HelveticaBold), body = await doc.embedFont(StandardFonts.Helvetica);
const page = doc.addPage([PAGE.w, PAGE.h]);
const line = (a, b, t = 1.5, c = rgb(0.1, 0.1, 0.12)) => page.drawLine({ start: { x: a[0], y: PAGE.h - a[1] }, end: { x: b[0], y: PAGE.h - b[1] }, thickness: t, color: c });
const ring = (r, t, c) => r.forEach((p, i) => line(p, r[(i + 1) % r.length], t, c));
page.drawText("SYNTHETIC T-11 - ROOM WITH OPENINGS", { x: 60, y: PAGE.h - 60, size: 24, font: bold });
page.drawText(`Scale bar: ${BAR_PT} pt = ${BAR_M} m`, { x: 100, y: PAGE.h - 150, size: 14, font: body });
line([100, BAR_Y], [100 + BAR_PT, BAR_Y], 2); line([100, BAR_Y - 10], [100, BAR_Y + 10], 2); line([100 + BAR_PT, BAR_Y - 10], [100 + BAR_PT, BAR_Y + 10], 2);
ring(OUTER, 2.5); ring(OPENING_A, 1.5, rgb(0.8, 0.2, 0.2)); ring(OPENING_B, 1.5, rgb(0.8, 0.2, 0.2));
page.drawText("Opening A", { x: 262, y: PAGE.h - 290, size: 9, font: body }); page.drawText("Opening B", { x: 402, y: PAGE.h - 350, size: 9, font: body });
const bytes = await doc.save({ useObjectStreams: false });
writeFileSync(out, bytes);
console.log(JSON.stringify({ file: "Synthetic-T11-Room.pdf", bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }));
