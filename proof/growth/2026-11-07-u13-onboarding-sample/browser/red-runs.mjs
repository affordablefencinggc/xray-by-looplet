// Expected-red runs for the U-13 journey (wk-b12, 2026-11-07). One deliberate one-line break per layer, the UNCHANGED harness run at both sizes, the file
// restored byte for byte (SHA-256 before and after, restored in a finally block), the failed checks compared with the prediction written BEFORE the run.
//   node red-runs.mjs <base url> [--only=name,name]
// The predictions below were written before any red run (see README, "Expected-red runs").
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const browserDir = import.meta.dirname, repoRoot = resolve(browserDir, "..", "..", "..", "..");
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8128/";
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const BREAKS = [
  // The break of architect/model.ts line 666 (the name "Courtyard studio / demonstration") is NOT run: that file is claimed by codex-1 on the board (stale claim, rule: message first).
  { name: "notice-dropped", layer: "the notice that says the loaded design is a demonstration, not the person's PDF", file: "src/studio/architect/ArchitectWorkspace.tsx",
    old: 'setNotice("Demonstration design loaded · not your PDF");', neu: 'setNotice("Design loaded");', predicted: ["b1a-demo-loaded-with-notice"] },
  { name: "replace-without-asking", layer: "the confirmation before the demonstration replaces a real design", file: "src/studio/architect/ArchitectWorkspace.tsx",
    old: "(p.walls.length || p.lines.length) &&", neu: "false &&", predicted: ["d3a-replace-asks-first", "d3b-nothing-written-while-the-review-is-open", "d3c-cancel-changes-nothing", "d4b-undo-restores-the-real-design"] },
  { name: "delete-takes-other-projects", layer: "which stored records belong to one project (permanent delete)", file: "src/studio/projectData.ts",
    old: "return place.id === projectId || place.id === encodeURIComponent(projectId);", neu: 'return place.id === projectId || place.id.startsWith("job-");', predicted: ["g2c-delete-leaves-the-real-project-byte-for-byte"] },
  { name: "card-statement-removed", layer: "the Getting started card's statement that nothing is an example", file: "src/studio/GettingStarted.tsx",
    old: "Nothing you see is an example: every quantity and price", neu: "Every quantity and price", predicted: ["a1-first-run-card"] },
  { name: "placeholder-label-changed", layer: "the label of the placeholder document", file: "src/studio/CalibrationPanel.tsx",
    old: 'sample: "sample",', neu: 'sample: "source",', predicted: ["a3-placeholder-says-sample"] },
];

const summary = [];
for (const b of BREAKS.filter((x) => !only.length || only.includes(x.name))) {
  const path = join(repoRoot, b.file), original = readFileSync(path), before = sha(original);
  const text = original.toString("utf8"), count = text.split(b.old).length - 1;
  if (count !== 1) throw new Error(b.name + ": the line to break occurs " + count + " times in " + b.file);
  const restore = () => { writeFileSync(path, original); if (sha(readFileSync(path)) !== before) throw new Error(b.name + ": restore is not byte for byte"); };
  process.once("SIGINT", () => { restore(); process.exit(130); });
  const row = { name: b.name, layer: b.layer, file: b.file, old: b.old, neu: b.neu, predicted: b.predicted, sha256Before: before, runs: [] };
  try {
    writeFileSync(path, Buffer.from(text.replace(b.old, () => b.neu), "utf8"));
    row.sha256Broken = sha(readFileSync(path));
    await sleep(4000);
    for (const vp of ["desktop", "tablet"]) {
      const r = spawnSync(process.execPath, [join(browserDir, "u13-journey.mjs"), baseUrl, "--viewport=" + vp, "--tag=" + b.name], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
      let failed = null;
      try { failed = JSON.parse(readFileSync(join(browserDir, "u13-journey-red-" + b.name + "-" + vp + ".json"), "utf8")).failedChecks; } catch { /* no result file */ }
      row.runs.push({ viewport: vp, exitCode: r.status, failedChecks: failed, matchesPrediction: failed ? JSON.stringify([...failed].map((x) => x.split(":")[1]).sort()) === JSON.stringify([...b.predicted].sort()) : false });
      console.log("[red " + b.name + " " + vp + "] exit " + r.status + " failed: " + JSON.stringify(failed));
    }
  } finally { restore(); row.sha256AfterRestore = sha(readFileSync(path)); row.restoredByteForByte = row.sha256AfterRestore === before; }
  summary.push(row);
  writeFileSync(join(browserDir, "red-runs-summary.json"), JSON.stringify(summary, null, 2) + "\n");
}
console.log(JSON.stringify(summary.map((s) => ({ name: s.name, restored: s.restoredByteForByte, runs: s.runs.map((r) => r.viewport + ":" + (r.matchesPrediction ? "as predicted" : "DIFFERENT")) })), null, 1));
