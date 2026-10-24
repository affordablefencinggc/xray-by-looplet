// Synthetic 14-sheet A3 landscape drawing set for the Drawings layout proof. Invented content only: a plan outline, a few labelled
// rooms and a title block per page. No customer plan, address or imagery.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const out = join(import.meta.dirname, "Synthetic-14-Sheet-Set.pdf");
const fixed = new Date("2026-10-25T00:00:00.000Z");
const W = 1190.55, H = 841.89, SHEETS = 14;
const NAMES = ["SITE PLAN", "FLOOR PLAN", "ROOF PLAN", "ELEVATIONS NORTH SOUTH", "ELEVATIONS EAST WEST", "SECTIONS", "SLAB PLAN", "FRAMING PLAN", "ELECTRICAL PLAN", "PLUMBING PLAN", "DETAILS 1", "DETAILS 2", "SCHEDULES", "NOTES"];
const doc = await PDFDocument.create();
doc.setTitle("Synthetic 14-sheet set"); doc.setAuthor("X-Ray synthetic fixture"); doc.setProducer("pdf-lib"); doc.setCreator("make-fixture.mjs");
doc.setCreationDate(fixed); doc.setModificationDate(fixed);
const bold = await doc.embedFont(StandardFonts.HelveticaBold), body = await doc.embedFont(StandardFonts.Helvetica);
const ink = rgb(0.1, 0.1, 0.12), red = rgb(0.75, 0.2, 0.2);
for (let n = 1; n <= SHEETS; n++) {
  const page = doc.addPage([W, H]);
  const line = (x0, y0, x1, y1, t = 1.5, c = ink) => page.drawLine({ start: { x: x0, y: H - y0 }, end: { x: x1, y: H - y1 }, thickness: t, color: c });
  const box = (x, y, w, h, t = 2) => { line(x, y, x + w, y, t); line(x + w, y, x + w, y + h, t); line(x + w, y + h, x, y + h, t); line(x, y + h, x, y, t); };
  box(30, 30, W - 60, H - 60, 3);
  box(W - 250, 30, 220, H - 60, 2);
  page.drawText(`SYNTHETIC SHEET ${n} - ${NAMES[n - 1]}`, { x: 60, y: H - 70, size: 26, font: bold });
  page.drawText(`Sheet ${n} of ${SHEETS}`, { x: W - 235, y: 70, size: 14, font: body });
  const ox = 120, oy = 160, ow = 640, oh = 440;
  box(ox, oy, ow, oh, 4);
  line(ox + 300, oy, ox + 300, oy + oh, 3);
  line(ox, oy + 240, ox + 300, oy + 240, 3);
  line(ox + 300, oy + 300, ox + ow, oy + 300, 3);
  box(ox + 120, oy - 6, 80, 12, 2); box(ox + 440, oy + oh - 6, 100, 12, 2);
  line(ox + 300, oy + 150, ox + 360, oy + 150 - 40, 1.5, red);
  page.drawText("LIVING", { x: ox + 120, y: H - (oy + 120), size: 16, font: body });
  page.drawText("KITCHEN", { x: ox + 120, y: H - (oy + 350), size: 16, font: body });
  page.drawText("BEDROOM", { x: ox + 420, y: H - (oy + 150), size: 16, font: body });
  page.drawText("BATH", { x: ox + 420, y: H - (oy + 380), size: 16, font: body });
  line(ox, oy + oh + 60, ox + 200, oy + oh + 60, 2); line(ox, oy + oh + 52, ox, oy + oh + 68, 2); line(ox + 200, oy + oh + 52, ox + 200, oy + oh + 68, 2);
  page.drawText("Scale bar: 200 pt = 5 m", { x: ox, y: H - (oy + oh + 90), size: 12, font: body });
}
const bytes = await doc.save({ useObjectStreams: false });
writeFileSync(out, bytes);
console.log(JSON.stringify({ file: "Synthetic-14-Sheet-Set.pdf", pages: SHEETS, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }));
