// Which register rows list a file? Usage: node scripts/who-lists.mjs <path> [<path> ...]
// Read-only. Prints, for each path, every row of PROFESSIONAL-A-Z-CHECKLIST.md whose text names the path (full path, or the path without a leading "src/studio/"),
// split into TICKED rows (an edit to the file expires them: avoid it, or plan a re-proof) and UNTICKED rows (an edit is safe for expiry).
// It also reads the pricing-rows package list (proof/growth/2026-10-22-az-pricing-rows/rows.mjs): a package row that lists the file only matters when that row is ticked in the register.
// This is a reading aid, not the authority: `node scripts/proof-expiry.mjs` and `node scripts/proof-expiry.mjs --register` on the COMMITTED tree are.
import { readFileSync, existsSync } from "node:fs";

const paths = process.argv.slice(2).map((p) => p.replace(/\\/g, "/"));
if (!paths.length) { console.error("usage: node scripts/who-lists.mjs <path> [<path> ...]"); process.exit(2); }
const register = readFileSync("PROFESSIONAL-A-Z-CHECKLIST.md", "utf8").split("\n");
const rowLine = /^- \[(x| )\] \*\*([A-Z]+-\d+) /;
const rows = register.map((line) => { const m = rowLine.exec(line); return m ? { id: m[2], ticked: m[1] === "x", line } : null; }).filter(Boolean);
const tickedById = new Map(rows.map((r) => [r.id, r.ticked]));
const rowsMjs = existsSync("proof/growth/2026-10-22-az-pricing-rows/rows.mjs") ? readFileSync("proof/growth/2026-10-22-az-pricing-rows/rows.mjs", "utf8").split("\n") : [];

/** Package row ids (rows.mjs) whose text names the file; the id is the nearest one seen above the line. */
function packageIds(path, short) {
  const found = new Set();
  let current = "";
  for (const line of rowsMjs) {
    const m = /^\s*"?([A-Z]-\d+)"?\s*:\s*\{/.exec(line) || /\bid:\s*"([A-Z]-\d+)"/.exec(line) || /^\s*"([A-Z]-\d+)"/.exec(line);
    if (m) current = m[1];
    if (current && (line.includes(path) || line.includes("src/studio/" + short))) found.add(current);
  }
  return [...found];
}

for (const path of paths) {
  const short = path.replace(/^src\/studio\//, "");
  const names = (line) => line.includes("`" + path + "`") || line.includes("`src/studio/" + short + "`") || line.includes(path);
  const hits = rows.filter((r) => names(r.line));
  const ticked = hits.filter((r) => r.ticked).map((r) => r.id);
  const unticked = hits.filter((r) => !r.ticked).map((r) => r.id);
  const pkg = packageIds(path, short);
  const pkgTicked = pkg.filter((id) => tickedById.get(id) === true);
  const pkgUnticked = pkg.filter((id) => !pkgTicked.includes(id));
  console.log(path);
  console.log("  ticked rows that name it (an edit expires them):   " + (ticked.length ? ticked.join(", ") : "none"));
  console.log("  unticked rows that name it (safe for expiry):      " + (unticked.length ? unticked.join(", ") : "none"));
  console.log("  package rows (rows.mjs) that list it, TICKED:      " + (pkgTicked.length ? pkgTicked.join(", ") + " (package route re-proof needed)" : "none"));
  console.log("  package rows (rows.mjs) that list it, not ticked:  " + (pkgUnticked.length ? pkgUnticked.join(", ") + " (not judged while the row is not verified)" : "none"));
  const risky = ticked.length || pkgTicked.length;
  console.log("  verdict: " + (risky ? "DO NOT EDIT without a plan for the re-proof; prefer a new module" : "free to edit as far as expiry goes (still claim it on the board)"));
}
