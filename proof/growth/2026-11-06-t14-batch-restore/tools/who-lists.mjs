// Usage: node proof/growth/2026-11-06-t14-batch-restore/tools/who-lists.mjs <file> [<file> ...]
// For each file: which TICKED register rows list it in their `Code:` list (editing it would expire them, see scripts/proof-expiry.mjs --register),
// and which pricing-rows package rows (proof/growth/2026-10-22-az-pricing-rows/rows.mjs) list it, with their state. Read-only.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerRows } from "../../../../scripts/proof-expiry-lib.mjs";

const root = resolve(import.meta.dirname, "../../../..");
const files = process.argv.slice(2);
const ticked = registerRows(readFileSync(resolve(root, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8"));
const { rows } = await import(new URL("../../2026-10-22-az-pricing-rows/rows.mjs", import.meta.url));
for (const file of files) {
  const reg = Object.entries(ticked).filter(([, row]) => row.code.includes(file)).map(([id]) => id);
  const pkg = Object.entries(rows).filter(([, row]) => (row.code ?? []).includes(file)).map(([id, row]) => `${id}(${row.state})`);
  console.log(`${file}\n  ticked register rows listing it: ${reg.length ? reg.join(", ") : "none"}\n  pricing-rows package rows listing it: ${pkg.length ? pkg.join(", ") : "none"}`);
}
