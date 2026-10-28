// T-05 review fixes: the journey of 2026-10-27 was re-run on the fixed code and its saved exports replaced. This compares each of the six saved CSV files with the one committed before the re-run
// (default: the integration tip this branch started from) once the random entity ids are replaced by their order of appearance and the line ends are made LF.
// Usage: node proof/growth/2026-10-28-t05-fixes/tests/rerun-exports-compare.mjs <previous-commit>
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const commit = process.argv[2];
if (!commit || !/^[0-9a-f]{7,40}$/.test(commit)) throw new Error("give the commit that holds the previous exports");
const base = "proof/growth/2026-10-27-t05-area-basis-csv/runs/";
let allSame = true;
for (const vp of ["desktop-1280x800", "tablet-834x1112"]) for (const f of ["takeoff-evidence.csv", "takeoff-evidence-after-reload.csv", "summary.csv"]) {
  const before = execFileSync("git", ["show", `${commit}:${base}${vp}/${f}`], { encoding: "utf8", maxBuffer: 1 << 26 });
  const after = readFileSync(base + vp + "/" + f, "utf8");
  const norm = (t) => { const ids = [...new Set([...t.matchAll(/"(?:area|perimeter)","([a-z0-9]{7})"/g)].map((m) => m[1]))]; let out = t.replace(/\r\n/g, "\n"); ids.forEach((id, i) => { out = out.split(id).join(`ID${i}`); }); return out; };
  const same = norm(before) === norm(after);
  console.log(`${vp} ${f}: ${same ? "same apart from the entity ids" : "DIFFERENT"}`);
  if (!same) allSame = false;
}
console.log(allSame ? "ALL SIX SAME" : "SOME DIFFER");
if (!allSame) process.exit(1);
