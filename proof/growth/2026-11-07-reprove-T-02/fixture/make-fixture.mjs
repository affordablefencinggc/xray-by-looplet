// Synthetic single-sheet plan for T-02: a room 5.00 m x 5.00 m drawn as a scan stretched 3% down the page, with a dimension each way.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ACROSS_PT, DIM_ACROSS, DIM_DOWN, DOWN_PT, OUTER, PAGE } from "./geometry.mjs";

const out = join(import.meta.dirname, "Synthetic-T02-Stretched-Scan.pdf");
const fixed = new Date("2026-10-29T00:00:00.000Z");
const doc = await PDFDocument.create();
doc.setTitle("Synthetic T-02 stretched scan"); doc.setAuthor("X-Ray synthetic fixture"); doc.setProducer("pdf-lib"); doc.setCreator("make-fixture.mjs");
doc.setCreationDate(fixed); doc.setModificationDate(fixed);
const bold = await doc.embedFont(StandardFonts.HelveticaBold), body = await doc.embedFont(StandardFonts.Helvetica);
const page = doc.addPage([PAGE.w, PAGE.h]);
const line = (a, b, t = 1.5, c = rgb(0.1, 0.1, 0.12)) => page.drawLine({ start: { x: a[0], y: PAGE.h - a[1] }, end: { x: b[0], y: PAGE.h - b[1] }, thickness: t, color: c });
const ring = (r, t, c) => r.forEach((p, i) => line(p, r[(i + 1) % r.length], t, c));
page.drawText("SYNTHETIC T-02 - SCAN STRETCHED DOWN THE PAGE - NOT CUSTOMER SOURCE", { x: 60, y: PAGE.h - 60, size: 20, font: bold });
page.drawText(`Room 5.00 m x 5.00 m. This copy is stretched: ${ACROSS_PT} pt across, ${DOWN_PT} pt down.`, { x: 60, y: PAGE.h - 90, size: 12, font: body });
ring(OUTER, 2.5);
const tick = (p, horizontal) => horizontal ? line([p[0], p[1] - 8], [p[0], p[1] + 8], 1.5) : line([p[0] - 8, p[1]], [p[0] + 8, p[1]], 1.5);
line(DIM_ACROSS[0], DIM_ACROSS[1], 1.5); tick(DIM_ACROSS[0], true); tick(DIM_ACROSS[1], true);
page.drawText("5.00 m", { x: 380, y: PAGE.h - 192, size: 11, font: body });
line(DIM_DOWN[0], DIM_DOWN[1], 1.5); tick(DIM_DOWN[0], false); tick(DIM_DOWN[1], false);
page.drawText("5.00 m", { x: 200, y: PAGE.h - 356, size: 11, font: body });
const bytes = await doc.save({ useObjectStreams: false });
writeFileSync(out, bytes);
console.log(JSON.stringify({ file: "Synthetic-T02-Stretched-Scan.pdf", bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }));
