// synthetic-setup.exe is ignored by the repository .gitignore (*.exe), so it is not committed. Recreate it before running the harness: node make-synthetic-setup.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";
writeFileSync(join(import.meta.dirname, "synthetic-setup.exe"), "MZ this is not an allowed attachment type\n");
console.log("written");
