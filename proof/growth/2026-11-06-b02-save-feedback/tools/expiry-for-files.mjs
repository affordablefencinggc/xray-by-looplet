// Which ticked rows would a change to these files expire?  node expiry-for-files.mjs <path> [<path> ...]
// Method 1 (register): the ticked rows whose own Code list in PROFESSIONAL-A-Z-CHECKLIST.md names the file (what `node scripts/proof-expiry.mjs --register` judges).
// Method 2 (rows.mjs): the rows of proof/growth/2026-10-22-az-pricing-rows/rows.mjs whose `code` list names the file and whose state there is verified (what `node scripts/proof-expiry.mjs` judges).
// Read-only: it never edits the register and never runs git.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const { registerRows } = await import(pathToFileURL(join(root, "scripts", "proof-expiry-lib.mjs")).href);
const { rows } = await import(pathToFileURL(join(root, "proof", "growth", "2026-10-22-az-pricing-rows", "rows.mjs")).href);
const ticked = registerRows(readFileSync(join(root, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8"));
const files = process.argv.slice(2);
const out = {};
for (const f of files) {
  const reg = Object.entries(ticked).filter(([, r]) => r.code.includes(f)).map(([id]) => id);
  const pricing = Object.entries(rows).filter(([, r]) => r.state === "verified" && (r.code ?? []).includes(f)).map(([id]) => id);
  out[f] = { register: reg, rowsMjs: pricing };
}
console.log(JSON.stringify({ tickedRowsInRegister: Object.keys(ticked).length, files: out }, null, 2));
