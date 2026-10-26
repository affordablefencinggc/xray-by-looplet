// Synthetic SITE PLAN for the refusal walk: a triangular building drawn as three filled grey wings, a boundary, 25 trees as circles and a printed scale, A1-style at 1:250.
// It is the same kind of sheet as a real site plan (slanted shapes, curves, no square walls), not a copy of any customer drawing.
export function sitePlanPdf() {
  const W = 1191, H = 842;
  const fy = (y) => H - y, f = (n) => String(Math.round(n * 100) / 100);
  const ops = [];
  // boundary (thin black polyline) and a dimension arrow
  ops.push("0 G 0.7 w 100 100 m 600 760 l 1100 100 l 100 100 l S");
  // the building: three filled grey wings (non-rectangular quads) like roof outlines
  ops.push("0.5 g");
  ops.push(`${f(300)} ${f(fy(300))} m ${f(520)} ${f(fy(620))} l ${f(580)} ${f(fy(590))} l ${f(360)} ${f(fy(270))} l f`);
  ops.push(`${f(900)} ${f(fy(300))} m ${f(680)} ${f(fy(620))} l ${f(620)} ${f(fy(590))} l ${f(840)} ${f(fy(270))} l f`);
  ops.push(`${f(330)} ${f(fy(260))} m ${f(870)} ${f(fy(260))} l ${f(870)} ${f(fy(330))} l ${f(330)} ${f(fy(330))} l f`);
  // trees as circles (4 curves each)
  ops.push("0.3 g");
  for (let i = 0; i < 25; i++) { const cx = 150 + (i * 97) % 900, cy = 120 + (i * 53) % 150, r = 14; const k = 0.5523 * r;
    ops.push(`${f(cx + r)} ${f(fy(cy))} m ${f(cx + r)} ${f(fy(cy) + k)} ${f(cx + k)} ${f(fy(cy) + r)} ${f(cx)} ${f(fy(cy) + r)} c ${f(cx - k)} ${f(fy(cy) + r)} ${f(cx - r)} ${f(fy(cy) + k)} ${f(cx - r)} ${f(fy(cy))} c ${f(cx - r)} ${f(fy(cy) - k)} ${f(cx - k)} ${f(fy(cy) - r)} ${f(cx)} ${f(fy(cy) - r)} c ${f(cx + k)} ${f(fy(cy) - r)} ${f(cx + r)} ${f(fy(cy) - k)} ${f(cx + r)} ${f(fy(cy))} c S`); }
  const text = (x, y, size, label) => `BT /F1 ${size} Tf ${x} ${fy(y)} Td (${label}) Tj ET`;
  const content = `${ops.join("\n")}\n0 g\n${text(900, 780, 14, "PROPOSED SITE PLAN")}\n${text(900, 800, 12, "SCALE 1:250 @ A1")}\n`;
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`, `<< /Length ${content.length} >>\nstream\n${content}endstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let pdf = "%PDF-1.4\n"; const offsets = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}
