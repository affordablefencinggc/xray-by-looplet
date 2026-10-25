// Runs each plan-style PDF straight through the engine (python -m xray.plan_trace_protocol) from the repository root: node proof/growth/2026-10-26-plan-styles/fixture/engine-run.mjs
import { readFileSync } from "node:fs"; import { createHash } from "node:crypto"; import { spawnSync } from "node:child_process";
const dir = "proof/growth/2026-10-26-plan-styles/fixture/";
const files = ["Plan-Style-A-Solid-Fill.pdf", "Plan-Style-B-Double-Line.pdf", "Plan-Style-C-Hatched-Outline.pdf", "Plan-Style-D-Thick-Stroke.pdf", "Plan-Style-E-Thin-Single-Line.pdf", "Plan-Style-G-Light-Grey-Fill.pdf"];
const out = {};
for (const f of files) {
  const buf = readFileSync(dir + f); const body = JSON.stringify({ pdfBase64: buf.toString("base64"), sha256: createHash("sha256").update(buf).digest("hex"), name: f });
  const r = spawnSync("python", ["-B", "-m", "xray.plan_trace_protocol"], { input: body, encoding: "utf8", env: { ...process.env, PYTHONPATH: "engine/python", PYTHONIOENCODING: "utf-8" }, maxBuffer: 64 * 1024 * 1024 });
  out[f] = { status: r.status, stderr: (r.stderr || "").slice(0, 600), stdout: r.stdout };
  let j = null; try { j = JSON.parse(r.stdout); } catch {}
  console.log("=====", f, "exit", r.status, "stdout bytes", (r.stdout || "").length, "stderr:", (r.stderr || "").slice(0, 200));
  if (j) console.log(JSON.stringify({ keys: Object.keys(j), ok: j.ok, error: j.error, message: j.message, summary: j.scene && j.scene.summary, selection: j.selection, status: j.status, notes: j.notes }, null, 0).slice(0, 1500));
}
