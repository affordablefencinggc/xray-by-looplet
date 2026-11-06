// Prints the markdown table of the R-14 expected-red runs from tests/red-<id>.json. node make-red-table.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const dir = import.meta.dirname;
const rows = readdirSync(dir).filter((f) => /^red-[a-z0-9-]+\.json$/.test(f) && !f.includes("first-attempt")).sort().map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
const lines = ["| Break (layer) | File | What it does | Checks that went red at each size (all predicted first) | Exact at both sizes | Restored byte for byte |", "|---|---|---|---|---|---|"];
for (const r of rows) {
  const vp = Object.values(r.viewports)[0];
  lines.push(`| ${r.id} | \`${r.file}\` | ${r.why} | ${vp.failing.length}: ${vp.failing.map((c) => "`" + c + "`").join(", ")} | ${r.exact ? "yes" : "NO"} | ${r.restoredByteForByte ? "yes" : "NO"} (blob ${r.blobBefore.slice(0, 10)}, \`git status -- src\` empty: ${r.gitStatusSrc === ""}) |`);
}
console.log(lines.join("\n"));
console.log("\n" + rows.length + " breaks, " + rows.filter((r) => r.exact).length + " exact");
