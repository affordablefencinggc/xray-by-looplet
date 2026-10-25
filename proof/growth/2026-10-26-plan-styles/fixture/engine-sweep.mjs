// Engine-only sweep: variants of the same plan (fill shade, wall thickness, stroke width). Run from the repository root: node proof/growth/2026-10-26-plan-styles/fixture/engine-sweep.mjs
import { writeFileSync } from "node:fs"; import { createHash } from "node:crypto"; import { spawnSync } from "node:child_process";
const W = 1191, H = 842, T = 6, X0 = 200, Y0 = 150, WW = 640, HH = 440;
const walls = [[X0, Y0, 80, T], [X0 + 160, Y0, WW - 160, T], [X0, Y0 + HH - T, 300, T], [X0 + 380, Y0 + HH - T, WW - 380, T], [X0, Y0, T, HH], [X0 + WW - T, Y0, T, HH], [X0 + 360, Y0 + T, T, 150], [X0 + 360, Y0 + 250, T, HH - 250 - T]];
const fy = y => H - y;
function pdf(head, opFor) { const ops = walls.map(([x, y, w, h]) => opFor(x, y, w, h)); const content = `${head}\n${ops.join("\n")}\n0 g\nBT /F1 14 Tf 900 ${fy(780)} Td (GROUND FLOOR PLAN) Tj ET\nBT /F1 12 Tf 900 ${fy(800)} Td (SCALE 1:100 @ A3) Tj ET\n`;
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`, `<< /Length ${content.length} >>\nstream\n${content}endstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let p = "%PDF-1.4\n"; const off = []; objs.forEach((o, i) => { off.push(p.length); p += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const x = p.length; p += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`; return p; }
const rect = (x, y, w, h, op) => `${x} ${fy(y + h)} ${w} ${h} re ${op}`;
const variants = {
  "grey 0.1 fill": pdf("0.1 g", (x, y, w, h) => rect(x, y, w, h, "f")),
  "grey 0.3 fill": pdf("0.3 g", (x, y, w, h) => rect(x, y, w, h, "f")),
  "grey 0.5 fill": pdf("0.5 g", (x, y, w, h) => rect(x, y, w, h, "f")),
  "black 4pt walls (140 mm)": pdf("0 g", (x, y, w, h) => w > h ? rect(x, y, w, 4, "f") : rect(x, y, 4, h, "f")),
  "black 12pt walls (420 mm)": pdf("0 g", (x, y, w, h) => w > h ? rect(x, y, w, 12, "f") : rect(x, y, 12, h, "f")),
  "closed outline rect, no hatch": pdf("0 G 0.5 w", (x, y, w, h) => rect(x, y, w, h, "S")),
  "double line, 12pt gap (420 mm) open ends": pdf("0 G 0.5 w", (x, y, w, h) => w > h ? `${x} ${fy(y)} m ${x + w} ${fy(y)} l S ${x} ${fy(y + 12)} m ${x + w} ${fy(y + 12)} l S` : `${x} ${fy(y)} m ${x} ${fy(y + h)} l S ${x + 12} ${fy(y)} m ${x + 12} ${fy(y + h)} l S`),
  "single stroke 2pt wide": pdf("0 G 2 w", (x, y, w, h) => w > h ? `${x} ${fy(y + h / 2)} m ${x + w} ${fy(y + h / 2)} l S` : `${x + w / 2} ${fy(y)} m ${x + w / 2} ${fy(y + h)} l S`),
};
for (const [name, text] of Object.entries(variants)) {
  const buf = Buffer.from(text, "latin1"); const body = JSON.stringify({ pdfBase64: buf.toString("base64"), sha256: createHash("sha256").update(buf).digest("hex"), name: name + ".pdf" });
  const r = spawnSync("python", ["-B", "-m", "xray.plan_trace_protocol"], { input: body, encoding: "utf8", env: { ...process.env, PYTHONPATH: "engine/python", PYTHONIOENCODING: "utf-8" } });
  let j = null; try { j = JSON.parse(r.stdout); } catch {}
  console.log(name.padEnd(42), j?.scene ? `walls ${j.scene.summary.wallRuns}, openings ${j.scene.summary.openings}, ${j.scene.summary.readMode}, thickness ${j.scene.summary.thicknessMm.median}` : "FAIL: " + (j?.error ?? r.stderr).slice(0, 90));
}
