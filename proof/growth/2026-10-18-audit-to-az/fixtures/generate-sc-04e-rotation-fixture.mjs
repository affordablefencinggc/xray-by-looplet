import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const root = resolve(dirname(fileURLToPath(import.meta.url)));
const output = resolve(root, "rotation-calibration-two-sheet-synthetic.pdf");
const pdf = await PDFDocument.create();
pdf.setTitle("Synthetic two-sheet scale calibration fixture");
pdf.setSubject("Automated UI verification only; no customer drawing or site information.");
pdf.setCreator("X-Ray audit-to-A–Z regression fixture");
const font = await pdf.embedFont(StandardFonts.Helvetica);

const first = pdf.addPage([600, 800]);
first.drawText("SYNTHETIC QA FIXTURE - NOT CUSTOMER SOURCE", { x: 48, y: 744, size: 15, font, color: rgb(0.12, 0.18, 0.22) });
first.drawText("Sheet 1 - known dimension is 400 PDF points = 4.00 m", { x: 48, y: 700, size: 12, font, color: rgb(0.12, 0.18, 0.22) });
first.drawLine({ start: { x: 100, y: 400 }, end: { x: 500, y: 400 }, thickness: 3, color: rgb(0.08, 0.1, 0.12) });
first.drawLine({ start: { x: 100, y: 388 }, end: { x: 100, y: 412 }, thickness: 2, color: rgb(0.08, 0.1, 0.12) });
first.drawLine({ start: { x: 500, y: 388 }, end: { x: 500, y: 412 }, thickness: 2, color: rgb(0.08, 0.1, 0.12) });
first.drawText("4.00 m", { x: 275, y: 416, size: 14, font, color: rgb(0.08, 0.1, 0.12) });

const second = pdf.addPage([800, 600]);
second.drawText("SYNTHETIC QA FIXTURE - SHEET 2", { x: 48, y: 544, size: 15, font, color: rgb(0.12, 0.18, 0.22) });
second.drawRectangle({ x: 100, y: 100, width: 600, height: 350, borderWidth: 3, borderColor: rgb(0.2, 0.35, 0.38) });
second.drawText("This sheet must keep its own 0 degree orientation", { x: 130, y: 270, size: 18, font, color: rgb(0.12, 0.18, 0.22) });

await mkdir(root, { recursive: true });
const bytes = await pdf.save({ useObjectStreams: false });
await writeFile(output, bytes, { flag: "wx" });
console.log(JSON.stringify({ output, bytes: bytes.byteLength }, null, 2));
