// Generates two synthetic PDFs for D-01: a four-page plan whose pages differ in size and rotation, and a two-page second file.
// No customer content: each page carries its own label, its nominal size and a coloured corner marker.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export const MIXED_PAGES = [
  { label: "A3 LANDSCAPE", w: 1191, h: 842, rotate: 0 },
  { label: "A4 PORTRAIT", w: 595, h: 842, rotate: 0 },
  { label: "A1 LANDSCAPE", w: 2384, h: 1684, rotate: 0 },
  { label: "A4 ROTATED 90", w: 595, h: 842, rotate: 90 },
];
export const SECOND_PAGES = [
  { label: "FILE TWO A3 LANDSCAPE", w: 1191, h: 842, rotate: 0 },
  { label: "FILE TWO LETTER PORTRAIT", w: 612, h: 792, rotate: 0 },
];
async function build(name, title, pages) {
  const fixed = new Date("2026-10-22T00:00:00.000Z");
  const doc = await PDFDocument.create();
  doc.setTitle(title); doc.setAuthor("X-Ray synthetic fixture"); doc.setProducer("pdf-lib"); doc.setCreator("make-fixture.mjs");
  doc.setCreationDate(fixed); doc.setModificationDate(fixed);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  pages.forEach((spec, index) => {
    const page = doc.addPage([spec.w, spec.h]);
    const unit = Math.min(spec.w, spec.h) / 10;
    page.drawRectangle({ x: unit / 4, y: unit / 4, width: spec.w - unit / 2, height: spec.h - unit / 2, borderWidth: unit / 12, borderColor: rgb(0.1, 0.1, 0.12) });
    page.drawRectangle({ x: unit / 2, y: spec.h - unit * 1.5, width: unit, height: unit, color: rgb(0.85, 0.2, 0.2) });
    page.drawText(`PAGE ${index + 1} - ${spec.label}`, { x: unit * 2, y: spec.h / 2, size: unit * 0.55, font, color: rgb(0.1, 0.3, 0.7) });
    page.drawText(`${spec.w} x ${spec.h} pt`, { x: unit * 2, y: spec.h / 2 - unit, size: unit * 0.4, font });
    if (spec.rotate) page.setRotation(degrees(spec.rotate));
  });
  const bytes = await doc.save({ useObjectStreams: false });
  writeFileSync(join(import.meta.dirname, name), bytes);
  return { file: name, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
}
if (import.meta.main) {
  console.log(JSON.stringify([
    await build("Synthetic-D01-Mixed-Sizes.pdf", "Synthetic D-01 mixed page sizes", MIXED_PAGES),
    await build("Synthetic-D01-Second-File.pdf", "Synthetic D-01 second file", SECOND_PAGES),
  ]));
}
